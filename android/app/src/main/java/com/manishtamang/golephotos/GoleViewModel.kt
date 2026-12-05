package com.manishtamang.golephotos

import android.app.Activity
import android.app.Application
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.manishtamang.golephotos.data.Api
import com.manishtamang.golephotos.data.ApiException
import com.manishtamang.golephotos.data.Crypto
import com.manishtamang.golephotos.data.GoogleSignIn
import com.manishtamang.golephotos.data.MediaInspector
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.SessionStore
import com.manishtamang.golephotos.data.Vault
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext

sealed interface Phase {
    data object Starting : Phase
    data class SignedOut(val error: String?) : Phase
    data object SigningIn : Phase
    data object Opening : Phase
    data class Failed(val message: String) : Phase
    data object Ready : Phase
}

enum class Tab { Photos, Favorites, Videos }

data class UploadTask(val id: Long, val name: String, val progress: Float = 0f, val done: Boolean = false, val error: String? = null)

class GoleViewModel(application: Application) : AndroidViewModel(application) {
    private val store = SessionStore(application)
    private val uploadSlots = Semaphore(2)
    private var api: Api? = null
    private var nextUploadId = 0L

    var serverUrl by mutableStateOf(store.serverUrl.ifEmpty { BuildConfig.SERVER_URL })
    var phase by mutableStateOf<Phase>(Phase.Starting)
        private set
    var email by mutableStateOf<String?>(null)
        private set
    var vault by mutableStateOf<Vault?>(null)
        private set
    var photos by mutableStateOf<List<Photo>>(emptyList())
        private set
    var refreshing by mutableStateOf(false)
        private set
    var tab by mutableStateOf(Tab.Photos)
    var notice by mutableStateOf<String?>(null)
    val uploads = mutableStateListOf<UploadTask>()

    init {
        val token = store.token
        if (token == null || serverUrl.isBlank()) phase = Phase.SignedOut(null) else open(Api(serverUrl, token))
    }

    val visible: List<Photo>
        get() = when (tab) {
            Tab.Photos -> photos
            Tab.Favorites -> photos.filter { it.favorite }
            Tab.Videos -> photos.filter { it.isVideo }
        }

    private fun normalizedUrl(): String {
        val trimmed = serverUrl.trim().trimEnd('/')
        require(trimmed.startsWith("https://") || trimmed.startsWith("http://")) { "Enter the server address, starting with https://" }
        return trimmed
    }

    fun signIn(activity: Activity) {
        viewModelScope.launch {
            phase = Phase.SigningIn
            try {
                val url = normalizedUrl()
                serverUrl = url
                store.serverUrl = url
                val client = Api(url)
                val idToken = GoogleSignIn.idToken(activity, client.googleClientId())
                val token = client.signInWithGoogle(idToken)
                store.token = token
                client.token = token
                open(client)
            } catch (error: GetCredentialCancellationException) {
                phase = Phase.SignedOut(null)
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                phase = Phase.SignedOut(error.message ?: "Could not sign in")
            }
        }
    }

    fun retry() {
        val token = store.token ?: return run { phase = Phase.SignedOut(null) }
        open(Api(serverUrl, token))
    }

    private fun open(client: Api) {
        viewModelScope.launch {
            phase = Phase.Opening
            try {
                val key = client.libraryKey()
                email = runCatching { client.me() }.getOrNull()
                val library = Vault(client, Crypto.aesKey(key), getApplication())
                withContext(Dispatchers.IO) { library.clearPlainFiles() }
                api = client
                vault = library
                phase = Phase.Ready
                refresh()
            } catch (error: ApiException) {
                when {
                    error.sessionExpired -> expire()
                    error.status == 409 -> phase = Phase.Failed("Open Gole Photos on the web and enter your passphrase once, then try again.")
                    else -> phase = Phase.Failed(error.message ?: "Could not open the library")
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                phase = Phase.Failed("Can't reach ${serverUrl}. ${error.message.orEmpty()}".trim())
            }
        }
    }

    fun refresh() {
        val library = vault ?: return
        if (refreshing) return
        viewModelScope.launch {
            refreshing = true
            try {
                photos = library.loadAll { photos = it }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                handle(error, "Could not load your library")
            } finally {
                refreshing = false
            }
        }
    }

    fun upload(uris: List<Uri>) {
        val library = vault ?: return
        val context = getApplication<Application>()
        for (uri in uris) {
            val id = nextUploadId++
            uploads += UploadTask(id, uri.lastPathSegment ?: "File")
            viewModelScope.launch {
                uploadSlots.withPermit {
                    try {
                        val file = withContext(Dispatchers.IO) { MediaInspector.describe(context, uri) }
                        update(id) { it.copy(name = file.name) }
                        val photo = library.upload(file) { done, total ->
                            update(id) { it.copy(progress = if (total > 0) done.toFloat() / total else 0f) }
                        }
                        photos = (photos + photo).sortedByDescending { it.capturedAt }
                        update(id) { it.copy(progress = 1f, done = true) }
                    } catch (error: CancellationException) {
                        throw error
                    } catch (error: Exception) {
                        update(id) { it.copy(error = error.message ?: "Upload failed") }
                        if (error is ApiException && error.sessionExpired) expire()
                    }
                }
                clearFinishedUploads()
            }
        }
    }

    private fun update(id: Long, change: (UploadTask) -> UploadTask) {
        val index = uploads.indexOfFirst { it.id == id }
        if (index >= 0) uploads[index] = change(uploads[index])
    }

    private suspend fun clearFinishedUploads() {
        if (uploads.any { !it.done && it.error == null }) return
        delay(4000)
        if (uploads.none { !it.done && it.error == null }) uploads.removeAll { it.done }
    }

    fun dismissFailedUploads() {
        uploads.removeAll { it.error != null }
    }

    fun setFavorite(photo: Photo, favorite: Boolean) {
        val library = vault ?: return
        viewModelScope.launch {
            try {
                val updated = library.setFavorite(photo, favorite)
                photos = photos.map { if (it.id == photo.id) updated else it }
            } catch (error: Exception) {
                handle(error, "Could not update favorite")
            }
        }
    }

    fun delete(photo: Photo) {
        val library = vault ?: return
        viewModelScope.launch {
            try {
                library.delete(photo)
                photos = photos.filterNot { it.id == photo.id }
                notice = "Deleted"
            } catch (error: Exception) {
                handle(error, "Could not delete")
            }
        }
    }

    fun save(photo: Photo, file: File) {
        val library = vault ?: return
        viewModelScope.launch {
            try {
                library.saveToDevice(photo, file)
                notice = "Saved to ${if (photo.isVideo) "Movies" else "Pictures"}/Gole Photos"
            } catch (error: Exception) {
                handle(error, "Could not save")
            }
        }
    }

    fun signOut(activity: Activity) {
        viewModelScope.launch {
            runCatching { api?.signOut() }
            GoogleSignIn.clear(activity)
            reset(null)
        }
    }

    private fun expire() {
        reset("Your session ended. Sign in again.")
    }

    private fun reset(error: String?) {
        store.token = null
        vault?.clearPlainFiles()
        api = null
        vault = null
        email = null
        photos = emptyList()
        uploads.clear()
        tab = Tab.Photos
        phase = Phase.SignedOut(error)
    }

    private fun handle(error: Exception, fallback: String) {
        if (error is ApiException && error.sessionExpired) return expire()
        notice = error.message ?: fallback
    }
}
