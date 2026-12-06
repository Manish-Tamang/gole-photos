package com.manishtamang.golephotos.backup

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.manishtamang.golephotos.data.Api
import com.manishtamang.golephotos.data.ApiException
import com.manishtamang.golephotos.data.Crypto
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.SessionStore
import com.manishtamang.golephotos.data.UploadJournal
import com.manishtamang.golephotos.data.Vault
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class BackupStatus(
    val running: Boolean = false,
    val total: Int = 0,
    val done: Int = 0,
    val current: String? = null,
    val progress: Float = 0f,
    val waiting: String? = null,
    val failed: Int = 0,
    val finishedAt: Long = 0L,
)

object Backup {
    private const val WORKERS = 3
    private val lock = Mutex()
    private val guard = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var job: Job? = null

    val status = MutableStateFlow(BackupStatus())
    val uploaded = MutableSharedFlow<Photo>(extraBufferCapacity = 256)

    fun start(context: Context) {
        if (job?.isActive == true) return
        val app = context.applicationContext
        job = scope.launch { run(app) }
    }

    fun stop() {
        job?.cancel()
    }

    fun unmetered(context: Context): Boolean {
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: return false
        val capabilities = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
    }

    private fun online(context: Context): Boolean {
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: return false
        val capabilities = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun wait(reason: String) {
        status.update { it.copy(running = false, current = null, waiting = reason) }
    }

    private suspend fun dropStaleJournals(context: Context, api: Api, waiting: List<DeviceItem>, ids: Set<String>) {
        val active = waiting.mapTo(hashSetOf()) { UploadJournal.fileName(it.ledgerKey) }
        for (journal in UploadJournal.all(context)) {
            if (journal.name in active) continue
            val state = journal.read()
            if (state != null && state.id !in ids) runCatching { api.discard(state.assets) }
            journal.clear()
        }
    }

    suspend fun run(context: Context) {
        if (!lock.tryLock()) return
        try {
            work(context)
        } finally {
            status.update { it.copy(running = false, current = null) }
            lock.unlock()
        }
    }

    private suspend fun work(context: Context) {
        val settings = BackupSettings(context)
        if (!settings.enabled) return wait("Backup is off")
        if (DeviceMedia.access(context) == MediaAccess.None) return wait("Allow access to photos and videos to back up")
        val session = SessionStore(context)
        val token = session.token ?: return wait("Sign in to back up")
        val server = session.serverUrl.ifBlank { return wait("Sign in to back up") }
        if (!online(context)) return wait("Waiting for a connection")
        if (settings.wifiOnly && !unmetered(context)) return wait("Waiting for Wi-Fi")

        val folders = settings.folderIds(DeviceMedia.folders(context))
        val ledger = settings.ledger()
        val pending = DeviceMedia.items(context, folders).filter { it.ledgerKey !in ledger }
        if (pending.isEmpty() && UploadJournal.all(context).isEmpty()) {
            status.update { BackupStatus(finishedAt = System.currentTimeMillis()) }
            return
        }

        status.update { BackupStatus(running = true, current = "Checking your library") }
        val api = Api(server, token)
        try {
            val vault = Vault(api, Crypto.aesKey(api.libraryKey()), context)
            val library = vault.loadAll {}
            val known = library.mapTo(hashSetOf()) { "${it.meta.name}|${it.meta.size}" }
            val (present, waiting) = pending.partition { it.matchKey in known }
            present.forEach { settings.record(it.ledgerKey) }
            dropStaleJournals(context, api, waiting, library.mapTo(hashSetOf()) { it.item.id })
            val missing = waiting.sortedByDescending { UploadJournal.of(context, it.ledgerKey).exists() }
            if (missing.isEmpty()) {
                status.update { BackupStatus(finishedAt = System.currentTimeMillis()) }
                return
            }
            status.update { it.copy(total = missing.size, current = null) }
            BackupService.promote(context)
            val seen = ConcurrentHashMap.newKeySet<String>().apply { addAll(known) }
            val queue = ArrayDeque(missing)
            val active = ConcurrentHashMap<String, Float>()
            var done = 0
            var failed = 0
            var stop: String? = null

            suspend fun next(): DeviceItem? = guard.withLock {
                if (stop != null) null else queue.removeFirstOrNull()
            }

            suspend fun halt(reason: String) = guard.withLock { if (stop == null) stop = reason }

            suspend fun finish(item: DeviceItem, error: Boolean) {
                guard.withLock {
                    done++
                    if (error) failed++
                    active.remove(item.ledgerKey)
                    status.update { it.copy(done = done, failed = failed, progress = active.values.sum()) }
                }
            }

            coroutineScope {
                repeat(WORKERS) {
                    launch {
                        while (true) {
                            ensureActive()
                            if (!BackupSettings(context).enabled) return@launch halt("Backup is off")
                            if (settings.wifiOnly && !unmetered(context)) return@launch halt("Waiting for Wi-Fi")
                            val item = next() ?: return@launch
                            if (item.matchKey in seen) {
                                settings.record(item.ledgerKey)
                                finish(item, error = false)
                                continue
                            }
                            active[item.ledgerKey] = 0f
                            status.update { it.copy(current = item.name, waiting = null) }
                            BackupService.promote(context)
                            try {
                                val photo = vault.upload(item.toPicked(), item.takenAt, UploadJournal.of(context, item.ledgerKey)) { sent, total ->
                                    if (active.containsKey(item.ledgerKey)) {
                                        active[item.ledgerKey] = if (total > 0) sent.toFloat() / total else 0f
                                        status.update { it.copy(progress = active.values.sum()) }
                                    }
                                }
                                seen += item.matchKey
                                settings.record(item.ledgerKey)
                                uploaded.tryEmit(photo)
                                finish(item, error = false)
                            } catch (error: CancellationException) {
                                throw error
                            } catch (error: ApiException) {
                                finish(item, error = true)
                                if (error.sessionExpired) return@launch halt("Sign in again to back up")
                            } catch (error: Exception) {
                                finish(item, error = true)
                                if (!online(context)) return@launch halt("Waiting for a connection")
                            }
                        }
                    }
                }
            }
            stop?.let { return wait(it) }
            status.update { BackupStatus(failed = failed, finishedAt = System.currentTimeMillis()) }
        } catch (error: CancellationException) {
            throw error
        } catch (error: ApiException) {
            wait(if (error.sessionExpired) "Sign in again to back up" else error.message ?: "Backup paused")
        } catch (error: Exception) {
            wait("Backup paused: ${error.message ?: "can't reach the server"}")
        }
    }
}
