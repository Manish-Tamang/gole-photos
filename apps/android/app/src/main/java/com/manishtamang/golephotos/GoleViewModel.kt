package com.manishtamang.golephotos

import android.app.Activity
import android.app.Application
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.manishtamang.golephotos.backup.Backup
import com.manishtamang.golephotos.backup.BackupScheduler
import com.manishtamang.golephotos.backup.BackupSettings
import com.manishtamang.golephotos.data.Api
import com.manishtamang.golephotos.data.ApiException
import com.manishtamang.golephotos.data.Crypto
import com.manishtamang.golephotos.data.GoogleSignIn
import com.manishtamang.golephotos.data.ItemFlags
import com.manishtamang.golephotos.data.MediaInspector
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.SessionStore
import com.manishtamang.golephotos.data.Vault
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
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

enum class Tab { Photos, Collections }

sealed interface Route {
    data object Home : Route
    data object Favorites : Route
    data object Videos : Route
    data object Recent : Route
    data object Archive : Route
    data object Bin : Route
    data object Screenshots : Route
    data class Album(val name: String) : Route
    data object Storage : Route
    data class BySize(val largest: Boolean) : Route
    data object Backup : Route
    data class AddTo(val album: String) : Route
}

data class Viewing(val route: Route, val startId: String)

data class AlbumSummary(val name: String, val count: Int, val cover: Photo)

data class StorageSummary(val total: Long, val photos: Long, val videos: Long, val bin: Long, val binCount: Int, val archiveCount: Int) {
    companion object {
        const val QUOTA = 100L * 1000 * 1000 * 1000
    }
}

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
    var avatar by mutableStateOf<ImageBitmap?>(null)
        private set
    private val avatarFile = File(application.filesDir, "avatar")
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
        viewModelScope.launch {
            avatar = withContext(Dispatchers.IO) {
                runCatching { BitmapFactory.decodeFile(avatarFile.path)?.asImageBitmap() }.getOrNull()
            }
        }
        viewModelScope.launch {
            Backup.uploaded.collect { photo -> if (vault != null) add(photo) }
        }
        val token = store.token
        if (token == null || serverUrl.isBlank()) phase = Phase.SignedOut(null) else open(Api(serverUrl, token))
    }

    val stack = mutableStateListOf<Route>()
    val route: Route get() = stack.lastOrNull() ?: Route.Home
    var viewing by mutableStateOf<Viewing?>(null)
    val backup = BackupSettings(application)
    var backupEnabled by mutableStateOf(backup.enabled)
        private set
    var wifiOnly by mutableStateOf(backup.wifiOnly)
        private set

    fun open(route: Route) {
        stack += route
    }

    fun back(): Boolean {
        if (viewing != null) {
            viewing = null
            return true
        }
        if (stack.isEmpty()) return false
        stack.removeAt(stack.lastIndex)
        return true
    }

    fun listFor(route: Route): List<Photo> = when (route) {
        Route.Home -> photos.filter { it.inLibrary }
        Route.Favorites -> photos.filter { it.favorite && !it.trashed }
        Route.Videos -> photos.filter { it.isVideo && it.inLibrary }
        Route.Recent -> photos.filter { !it.trashed }.sortedByDescending { it.uploadedAt }
        Route.Archive -> photos.filter { it.flags.archived && !it.trashed }
        Route.Bin -> photos.filter { it.trashed }.sortedByDescending { it.flags.trashedAt }
        Route.Screenshots -> photos.filter { it.isScreenshot && !it.trashed }
        is Route.Album -> photos.filter { route.name in it.flags.albums && !it.trashed }
        is Route.BySize -> photos.filter { !it.trashed }.let { list ->
            if (route.largest) list.sortedByDescending { it.meta.size } else list.sortedBy { it.meta.size }
        }
        is Route.AddTo -> photos.filter { it.inLibrary && route.album !in it.flags.albums }
        Route.Storage, Route.Backup -> emptyList()
    }

    fun albums(): List<AlbumSummary> = photos
        .filter { !it.trashed }
        .flatMap { photo -> photo.flags.albums.map { it to photo } }
        .groupBy({ it.first }, { it.second })
        .map { (name, items) -> AlbumSummary(name, items.size, items.first()) }
        .sortedBy { it.name.lowercase() }

    fun storage(): StorageSummary {
        var images = 0L
        var videos = 0L
        var bin = 0L
        var binCount = 0
        var archiveCount = 0
        for (photo in photos) {
            when {
                photo.trashed -> {
                    bin += photo.meta.size
                    binCount++
                }
                photo.isVideo -> videos += photo.meta.size
                else -> images += photo.meta.size
            }
            if (photo.flags.archived && !photo.trashed) archiveCount++
        }
        return StorageSummary(images + videos + bin, images, videos, bin, binCount, archiveCount)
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
                launch {
                    val profile = runCatching { client.me() }.getOrNull() ?: return@launch
                    email = profile.email
                    profile.image?.let { loadAvatar(client, it) }
                }
                val library = Vault(client, Crypto.aesKey(key), getApplication())
                withContext(Dispatchers.IO) { library.clearPlainFiles() }
                api = client
                vault = library
                photos = library.cachedPhotos()
                phase = Phase.Ready
                refresh()
                startBackup()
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
                val showPages = photos.isEmpty()
                photos = library.loadAll { if (showPages) photos = it }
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
                        add(photo)
                        persist()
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

    private fun add(photo: Photo) {
        if (photos.any { it.id == photo.id }) return
        photos = (photos + photo).sortedWith(Photo.newestFirst)
    }

    private fun replace(updated: Map<String, Photo>) {
        if (updated.isEmpty()) return
        photos = photos.map { updated[it.id] ?: it }
    }

    private fun change(targets: List<Photo>, done: String?, failure: String, update: (ItemFlags) -> ItemFlags) {
        val library = vault ?: return
        val pending = targets.map { it to it.copy(flags = update(it.flags)) }.filter { (before, after) -> before.flags != after.flags }
        if (pending.isEmpty()) return
        replace(pending.associate { (_, after) -> after.id to after })
        viewModelScope.launch {
            val slots = Semaphore(4)
            val saved = mutableMapOf<String, Photo>()
            val reverted = mutableMapOf<String, Photo>()
            var expired = false
            coroutineScope {
                pending.forEach { (before, after) ->
                    launch {
                        slots.withPermit {
                            try {
                                saved[after.id] = library.setFlags(before, after.flags)
                            } catch (error: CancellationException) {
                                throw error
                            } catch (error: Exception) {
                                reverted[before.id] = before
                                if (error is ApiException && error.sessionExpired) expired = true
                            }
                        }
                    }
                }
            }
            if (expired) return@launch expire()
            replace(saved + reverted)
            persist()
            notice = if (reverted.isNotEmpty()) "$failure (${reverted.size})" else done
        }
    }

    private fun count(targets: List<Photo>) = if (targets.size == 1) "1 item" else "${targets.size} items"

    fun setFavorite(targets: List<Photo>, favorite: Boolean) =
        change(targets, null, "Could not update favorites") { it.copy(favorite = favorite) }

    fun setArchived(targets: List<Photo>, archived: Boolean) =
        change(targets, if (archived) "${count(targets)} archived" else "${count(targets)} moved to Photos", "Could not update archive") {
            it.copy(archived = archived)
        }

    fun moveToBin(targets: List<Photo>) {
        val now = System.currentTimeMillis()
        change(targets, "${count(targets)} moved to bin", "Could not move to bin") { it.copy(trashedAt = now) }
    }

    fun restore(targets: List<Photo>) =
        change(targets, "${count(targets)} restored", "Could not restore") { it.copy(trashedAt = null) }

    fun addToAlbum(targets: List<Photo>, album: String) {
        val name = album.trim().take(80)
        if (name.isEmpty()) return
        change(targets, "Added to $name", "Could not add to album") { if (name in it.albums) it else it.copy(albums = it.albums + name) }
    }

    fun removeFromAlbum(targets: List<Photo>, album: String) =
        change(targets, "Removed from $album", "Could not remove from album") { it.copy(albums = it.albums - album) }

    fun renameAlbum(from: String, to: String) {
        val name = to.trim().take(80)
        if (name.isEmpty() || name == from) return
        change(photos.filter { from in it.flags.albums }, "Album renamed", "Could not rename album") { flags ->
            flags.copy(albums = (flags.albums.map { if (it == from) name else it }).distinct())
        }
        val index = stack.indexOfLast { it == Route.Album(from) }
        if (index >= 0) stack[index] = Route.Album(name)
    }

    fun deleteAlbum(name: String) {
        change(photos.filter { name in it.flags.albums }, "Album deleted", "Could not delete album") { it.copy(albums = it.albums - name) }
        stack.removeAll { it == Route.Album(name) }
    }

    fun deleteForever(targets: List<Photo>) {
        val library = vault ?: return
        if (targets.isEmpty()) return
        viewModelScope.launch {
            val slots = Semaphore(4)
            val removed = mutableSetOf<String>()
            var failed = 0
            coroutineScope {
                targets.forEach { photo ->
                    launch {
                        slots.withPermit {
                            try {
                                library.delete(photo)
                                removed += photo.id
                            } catch (error: CancellationException) {
                                throw error
                            } catch (error: Exception) {
                                failed++
                            }
                        }
                    }
                }
            }
            photos = photos.filterNot { it.id in removed }
            persist()
            notice = if (failed > 0) "Could not delete $failed" else "${count(targets)} deleted forever"
        }
    }

    fun save(photo: Photo) {
        val library = vault ?: return
        viewModelScope.launch {
            try {
                notice = "Saving…"
                library.saveToDevice(photo)
                notice = "Saved to ${if (photo.isVideo) "Movies" else "Pictures"}/Gole Photos"
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                handle(error, "Could not save")
            }
        }
    }

    fun setBackup(enabled: Boolean) {
        backup.enabled = enabled
        backupEnabled = enabled
        BackupScheduler.schedule(getApplication())
        if (enabled) Backup.start(getApplication()) else Backup.stop()
    }

    fun setBackupWifiOnly(value: Boolean) {
        backup.wifiOnly = value
        wifiOnly = value
        BackupScheduler.schedule(getApplication())
        if (backupEnabled) Backup.start(getApplication())
    }

    fun setBackupFolders(ids: Set<String>) {
        backup.folders = ids
        if (backupEnabled) Backup.start(getApplication())
    }

    fun startBackup() {
        if (!backupEnabled) return
        BackupScheduler.schedule(getApplication())
        Backup.start(getApplication())
    }

    private fun persist() {
        val library = vault ?: return
        val snapshot = photos
        viewModelScope.launch(Dispatchers.IO) { library.remember(snapshot) }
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

    private fun loadAvatar(client: Api, url: String) {
        viewModelScope.launch {
            val image = withContext(Dispatchers.IO) {
                runCatching {
                    val bytes = client.download(url.replace(Regex("=s\\d+(-c)?$"), "=s192-c"))
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.also { avatarFile.writeBytes(bytes) }
                }.getOrNull()
            }
            if (image != null && phase !is Phase.SignedOut) avatar = image.asImageBitmap()
        }
    }

    private fun reset(error: String?) {
        Backup.stop()
        backup.clear()
        backupEnabled = false
        wifiOnly = true
        BackupScheduler.schedule(getApplication())
        stack.clear()
        viewing = null
        store.token = null
        vault?.clearAll()
        api = null
        vault = null
        email = null
        avatar = null
        avatarFile.delete()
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
