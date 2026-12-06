package com.manishtamang.golephotos.data

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.LruCache
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID
import javax.crypto.SecretKey
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class Vault(private val api: Api, private val masterKey: SecretKey, private val context: Context) {
    private val thumbnails = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 8).toInt()) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }
    private val images = LruCache<String, Bitmap>(4)
    private val downloads = Semaphore(6)
    private val transfers = Semaphore(3)
    private val plainDir = File(context.cacheDir, "plain").apply { mkdirs() }
    private val thumbDir = File(context.cacheDir, "thumbs").apply { mkdirs() }
    private val itemsFile = File(context.cacheDir, "items.json")

    fun clearPlainFiles() {
        plainDir.listFiles()?.forEach { it.delete() }
    }

    fun clearAll() {
        clearPlainFiles()
        thumbDir.listFiles()?.forEach { it.delete() }
        itemsFile.delete()
        thumbnails.evictAll()
        images.evictAll()
    }

    private fun open(item: VaultItem): Photo {
        val fileKey = Crypto.unwrapFileKey(masterKey, item.key, item.id)
        val meta = ItemMeta.from(JSONObject(Crypto.open(fileKey, item.meta, Crypto.Aad.meta(item.id)).decodeToString()))
        val flags = item.flags?.let {
            runCatching {
                ItemFlags.from(JSONObject(Crypto.open(fileKey, it, Crypto.Aad.flags(item.id)).decodeToString()))
            }.getOrNull()
        } ?: ItemFlags()
        return Photo(item, meta, fileKey, flags)
    }

    private suspend fun openAll(items: List<VaultItem>): List<Photo> = withContext(Dispatchers.Default) {
        items.chunked(64)
            .map { batch -> async { batch.mapNotNull { runCatching { open(it) }.getOrNull() } } }
            .awaitAll()
            .flatten()
    }

    suspend fun cachedPhotos(): List<Photo> = withContext(Dispatchers.IO) {
        val items = runCatching {
            JSONArray(itemsFile.readText()).objects().map(VaultItem::from)
        }.getOrNull() ?: return@withContext emptyList()
        openAll(items).sortedWith(Photo.newestFirst)
    }

    suspend fun loadAll(onPage: (List<Photo>) -> Unit): List<Photo> {
        val items = mutableListOf<VaultItem>()
        val photos = mutableListOf<Photo>()
        var before: VaultItem? = null
        do {
            val (page, hasMore) = api.items(before)
            items += page
            photos += openAll(page)
            if (hasMore) onPage(photos.sortedWith(Photo.newestFirst))
            before = page.lastOrNull()
        } while (hasMore && before != null)
        withContext(Dispatchers.IO) {
            runCatching { itemsFile.writeText(JSONArray(items.map { it.toJson() }).toString()) }
        }
        return photos.sortedWith(Photo.newestFirst)
    }

    fun remember(photos: List<Photo>) {
        runCatching { itemsFile.writeText(JSONArray(photos.map { it.item.toJson() }).toString()) }
    }

    fun cachedThumbnail(photo: Photo): Bitmap? = thumbnails.get(photo.id)

    suspend fun thumbnail(photo: Photo): Bitmap? {
        thumbnails.get(photo.id)?.let { return it }
        val url = photo.item.thumb ?: return null
        val disk = File(thumbDir, photo.id)
        val sealed = withContext(Dispatchers.IO) { disk.takeIf { it.exists() }?.readBytes() }
            ?: downloads.withPermit { api.download(url) }.also { bytes ->
                withContext(Dispatchers.IO) { runCatching { disk.writeBytes(bytes) } }
            }
        return withContext(Dispatchers.Default) {
            val bytes = runCatching { Crypto.openBlob(photo.fileKey, sealed, Crypto.Aad.thumb(photo.id)) }
                .onFailure { disk.delete() }
                .getOrThrow()
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.also { thumbnails.put(photo.id, it) }
        }
    }

    suspend fun chunk(photo: Photo, index: Int): ByteArray {
        val sealed = downloads.withPermit { api.download(photo.item.chunks[index]) }
        return withContext(Dispatchers.Default) {
            Crypto.openBlob(photo.fileKey, sealed, Crypto.Aad.chunk(photo.id, index, photo.item.chunks.size))
        }
    }

    private suspend fun streamChunks(photo: Photo, onProgress: (Float) -> Unit, write: suspend (ByteArray) -> Unit) =
        coroutineScope {
            val count = photo.item.chunks.size
            val window = ArrayDeque<Deferred<ByteArray>>()
            var next = 0
            while (next < count && window.size < 4) {
                val index = next++
                window += async { chunk(photo, index) }
            }
            for (done in 1..count) {
                val data = window.removeFirst().await()
                if (next < count) {
                    val index = next++
                    window += async { chunk(photo, index) }
                }
                write(data)
                onProgress(done.toFloat() / count)
            }
        }

    suspend fun decryptBytes(photo: Photo, onProgress: (Float) -> Unit): ByteArray {
        val out = ByteArrayOutputStream(photo.meta.size.coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
        streamChunks(photo, onProgress) { out.write(it) }
        if (out.size().toLong() != photo.meta.size) throw DecryptionException("Decrypted size does not match")
        return out.toByteArray()
    }

    fun plainFile(photo: Photo): File = File(plainDir, photo.id)

    suspend fun decryptToFile(photo: Photo, onProgress: (Float) -> Unit): File {
        val target = plainFile(photo)
        if (target.exists() && target.length() == photo.meta.size) return target
        val partial = File(plainDir, "${photo.id}.part")
        withContext(Dispatchers.IO) {
            partial.outputStream().buffered().use { out: OutputStream ->
                streamChunks(photo, onProgress) { data -> withContext(Dispatchers.IO) { out.write(data) } }
            }
        }
        if (partial.length() != photo.meta.size) {
            partial.delete()
            throw DecryptionException("Decrypted size does not match")
        }
        partial.renameTo(target)
        return target
    }

    fun cachedImage(photo: Photo): Bitmap? = images.get(photo.id)

    suspend fun image(photo: Photo, maxEdge: Int, onProgress: (Float) -> Unit): Bitmap? {
        images.get(photo.id)?.let { return it }
        val bytes = decryptBytes(photo, onProgress)
        return withContext(Dispatchers.Default) {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            if (bounds.outWidth <= 0) return@withContext null
            var sample = 1
            while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
            val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
                ?: return@withContext null
            val orientation = runCatching {
                ExifInterface(ByteArrayInputStream(bytes)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
            MediaInspector.orient(bitmap, orientation).also { images.put(photo.id, it) }
        }
    }

    suspend fun setFlags(photo: Photo, flags: ItemFlags): Photo {
        val sealed = withContext(Dispatchers.Default) {
            Crypto.seal(photo.fileKey, flags.toJson().toString().toByteArray(), Crypto.Aad.flags(photo.id))
        }
        api.setFlags(photo.id, sealed)
        return photo.copy(item = photo.item.copy(flags = sealed), flags = flags)
    }

    suspend fun delete(photo: Photo) {
        api.deleteItem(photo.id)
        thumbnails.remove(photo.id)
        images.remove(photo.id)
        File(thumbDir, photo.id).delete()
        plainFile(photo).delete()
    }

    suspend fun saveToDevice(photo: Photo) = withContext(Dispatchers.IO) {
        check(Build.VERSION.SDK_INT >= 29) { "Saving needs Android 10 or newer" }
        val file = decryptToFile(photo) {}
        val collection = if (photo.isVideo) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val folder = if (photo.isVideo) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_PICTURES
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, photo.meta.name)
            put(MediaStore.MediaColumns.MIME_TYPE, photo.meta.type)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$folder/Gole Photos")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(collection, values) ?: error("Could not create the file")
        try {
            resolver.openOutputStream(uri)?.use { out -> file.inputStream().use { it.copyTo(out) } }
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (error: Exception) {
            resolver.delete(uri, null, null)
            throw error
        } finally {
            file.delete()
        }
    }

    suspend fun upload(
        file: PickedFile,
        takenFallback: Long? = null,
        journal: UploadJournal? = null,
        onProgress: (Long, Long) -> Unit,
    ): Photo {
        if (file.size <= 0) throw IllegalArgumentException("${file.name}: unknown or empty file")
        if (file.size > Crypto.MAX_FILE_BYTES) throw IllegalArgumentException("${file.name} is larger than 2 GB")

        val saved = journal?.let { withContext(Dispatchers.IO) { it.read() } }
        val resumed = saved?.takeIf { it.size == file.size }?.let { state ->
            runCatching { state to Crypto.unwrapFileKey(masterKey, state.key, state.id) }.getOrNull()
        }
        if (saved != null && resumed == null) {
            runCatching { api.discard(saved.assets) }
            withContext(Dispatchers.IO) { journal?.clear() }
        }

        val id = resumed?.first?.id ?: UUID.randomUUID().toString()
        val (fileKey, wrappedKey) = resumed?.let { it.second to it.first.key } ?: Crypto.createFileKey(masterKey, id)
        var state = resumed?.first ?: UploadState(id, wrappedKey, file.size, thumbDone = false, thumb = null, parts = emptyMap())
        val guard = Mutex()

        val media = withContext(Dispatchers.IO) { MediaInspector.inspect(context, file) }
        val meta = ItemMeta(
            name = file.name.take(255),
            type = file.type,
            size = file.size,
            lastModified = file.lastModified,
            width = media.width,
            height = media.height,
            kind = media.kind,
            takenAt = media.takenAt ?: takenFallback?.takeIf { Dates.fromName(file.name) == null && it > 0 },
            duration = media.duration,
        )
        val count = ((file.size + Crypto.CHUNK_SIZE - 1) / Crypto.CHUNK_SIZE).toInt()
        val thumbSize = media.thumbnail?.size?.toLong() ?: 0L
        val total = file.size + thumbSize
        fun chunkLength(index: Int) = minOf(Crypto.CHUNK_SIZE.toLong(), file.size - index.toLong() * Crypto.CHUNK_SIZE).toInt()
        var progress = state.parts.keys.filter { it < count }.sumOf { chunkLength(it).toLong() } +
            if (state.thumbDone) thumbSize else 0L
        onProgress(progress.coerceAtMost(total), total)

        suspend fun commit(sent: Long, change: (UploadState) -> UploadState) = guard.withLock {
            state = change(state)
            journal?.let { withContext(Dispatchers.IO) { it.write(state) } }
            progress += sent
            onProgress(progress.coerceAtMost(total), total)
        }

        try {
            journal?.let { withContext(Dispatchers.IO) { it.write(state) } }
            withContext(Dispatchers.IO) {
                coroutineScope {
                    if (!state.thumbDone) {
                        launch {
                            val thumbId = media.thumbnail?.let { thumb ->
                                val sealed = Crypto.sealBlob(fileKey, thumb, Crypto.Aad.thumb(id))
                                transfers.withPermit { api.uploadBlob(sealed) }.also {
                                    runCatching { File(thumbDir, id).writeBytes(sealed) }
                                }
                            }
                            commit(thumbSize) { it.copy(thumbDone = true, thumb = thumbId) }
                        }
                    }
                    if ((0 until count).any { it !in state.parts }) {
                        val input = context.contentResolver.openInputStream(file.uri)
                            ?: throw IllegalStateException("Could not read ${file.name}")
                        try {
                            for (index in 0 until count) {
                                ensureActive()
                                val expected = chunkLength(index)
                                if (index in state.parts) {
                                    if (input.skipFully(expected.toLong()) != expected.toLong()) {
                                        throw IllegalStateException("${file.name} changed while uploading")
                                    }
                                    continue
                                }
                                transfers.acquire()
                                val buffer = try {
                                    ByteArray(expected).also {
                                        if (input.readFully(it, expected) != expected) {
                                            throw IllegalStateException("${file.name} changed while uploading")
                                        }
                                    }
                                } catch (error: Throwable) {
                                    transfers.release()
                                    throw error
                                }
                                launch {
                                    val sealed = Crypto.sealBlob(fileKey, buffer, Crypto.Aad.chunk(id, index, count))
                                    val assetId = api.uploadBlob(sealed)
                                    commit(expected.toLong()) { it.copy(parts = it.parts + (index to assetId)) }
                                }.invokeOnCompletion { transfers.release() }
                            }
                        } finally {
                            input.close()
                        }
                    }
                }
            }
            val chunks = (0 until count).map { state.parts[it] ?: throw IllegalStateException("Missing part $it of ${file.name}") }
            val body = JSONObject()
                .put("id", id)
                .put("key", wrappedKey.toJson())
                .put("meta", Crypto.seal(fileKey, meta.toJson().toString().toByteArray(), Crypto.Aad.meta(id)).toJson())
                .put("thumb", state.thumb ?: JSONObject.NULL)
                .put("chunks", JSONArray(chunks))
            val item = api.createItem(body)
            journal?.let { withContext(NonCancellable + Dispatchers.IO) { it.clear() } }
            media.thumbnail?.let { bytes -> BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { thumbnails.put(id, it) } }
            return Photo(item, meta, fileKey, ItemFlags())
        } catch (error: Throwable) {
            if (journal != null && error is ApiException && error.status == 409) {
                withContext(NonCancellable + Dispatchers.IO) { journal.clear() }
            } else if (journal == null || !error.resumable) {
                withContext(NonCancellable) {
                    runCatching { api.discard(state.assets) }
                    journal?.let { withContext(Dispatchers.IO) { it.clear() } }
                }
            }
            throw error
        }
    }
}

private val Throwable.resumable: Boolean
    get() = when (this) {
        is CancellationException -> true
        is ApiException -> status == 401 || status == 408 || status == 429 || status >= 500
        is IOException -> true
        else -> false
    }

private fun InputStream.skipFully(length: Long): Long {
    var total = 0L
    while (total < length) {
        val skipped = skip(length - total)
        if (skipped > 0) {
            total += skipped
        } else {
            if (read() < 0) break
            total++
        }
    }
    return total
}

private fun InputStream.readFully(buffer: ByteArray, length: Int): Int {
    var total = 0
    while (total < length) {
        val read = read(buffer, total, length - total)
        if (read < 0) break
        total += read
    }
    return total
}
