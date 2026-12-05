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
import java.io.File
import java.io.InputStream
import java.util.UUID
import javax.crypto.SecretKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class Vault(private val api: Api, private val masterKey: SecretKey, private val context: Context) {
    private val thumbnails = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 8).toInt()) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }
    private val downloads = Semaphore(6)
    private val plainDir = File(context.cacheDir, "plain").apply { mkdirs() }

    fun clearPlainFiles() {
        plainDir.listFiles()?.forEach { it.delete() }
    }

    private fun open(item: VaultItem): Photo {
        val fileKey = Crypto.unwrapFileKey(masterKey, item.key, item.id)
        val meta = ItemMeta.from(JSONObject(Crypto.open(fileKey, item.meta, Crypto.Aad.meta(item.id)).decodeToString()))
        val favorite = item.flags?.let {
            runCatching {
                JSONObject(Crypto.open(fileKey, it, Crypto.Aad.flags(item.id)).decodeToString()).optBoolean("favorite")
            }.getOrDefault(false)
        } ?: false
        return Photo(item, meta, fileKey, favorite)
    }

    suspend fun loadAll(onPage: (List<Photo>) -> Unit): List<Photo> {
        val photos = mutableListOf<Photo>()
        var before: VaultItem? = null
        do {
            val (items, hasMore) = api.items(before)
            val opened = withContext(Dispatchers.Default) {
                coroutineScope {
                    items.chunked(50).map { batch -> async { batch.mapNotNull { runCatching { open(it) }.getOrNull() } } }
                        .awaitAll()
                        .flatten()
                }
            }
            photos += opened
            onPage(photos.sortedByDescending { it.capturedAt })
            before = items.lastOrNull()
        } while (hasMore && before != null)
        return photos.sortedByDescending { it.capturedAt }
    }

    fun cachedThumbnail(photo: Photo): Bitmap? = thumbnails.get(photo.id)

    suspend fun thumbnail(photo: Photo): Bitmap? {
        thumbnails.get(photo.id)?.let { return it }
        val url = photo.item.thumb ?: return null
        val sealed = downloads.withPermit { api.download(url) }
        return withContext(Dispatchers.Default) {
            val bytes = Crypto.openBlob(photo.fileKey, sealed, Crypto.Aad.thumb(photo.id))
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.also { thumbnails.put(photo.id, it) }
        }
    }

    fun plainFile(photo: Photo): File = File(plainDir, photo.id)

    suspend fun decryptToFile(photo: Photo, onProgress: (Float) -> Unit): File {
        val target = plainFile(photo)
        if (target.exists() && target.length() == photo.meta.size) return target
        val partial = File(plainDir, "${photo.id}.part")
        val count = photo.item.chunks.size
        partial.outputStream().buffered().use { out ->
            photo.item.chunks.forEachIndexed { index, url ->
                val sealed = downloads.withPermit { api.download(url) }
                val plain = withContext(Dispatchers.Default) {
                    Crypto.openBlob(photo.fileKey, sealed, Crypto.Aad.chunk(photo.id, index, count))
                }
                withContext(Dispatchers.IO) { out.write(plain) }
                onProgress((index + 1f) / count)
            }
        }
        if (partial.length() != photo.meta.size) {
            partial.delete()
            throw DecryptionException("Decrypted size does not match")
        }
        partial.renameTo(target)
        return target
    }

    suspend fun decodeImage(file: File, maxEdge: Int): Bitmap? = withContext(Dispatchers.Default) {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, bounds)
        if (bounds.outWidth <= 0) return@withContext null
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
        val bitmap = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return@withContext null
        val orientation = runCatching {
            ExifInterface(file.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
        }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
        MediaInspector.orient(bitmap, orientation)
    }

    suspend fun setFavorite(photo: Photo, favorite: Boolean): Photo {
        val flags = JSONObject().put("favorite", favorite).toString().toByteArray()
        api.setFlags(photo.id, Crypto.seal(photo.fileKey, flags, Crypto.Aad.flags(photo.id)))
        return photo.copy(favorite = favorite)
    }

    suspend fun delete(photo: Photo) {
        api.deleteItem(photo.id)
        thumbnails.remove(photo.id)
        plainFile(photo).delete()
    }

    suspend fun saveToDevice(photo: Photo, file: File) = withContext(Dispatchers.IO) {
        check(Build.VERSION.SDK_INT >= 29) { "Saving needs Android 10 or newer" }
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
        }
    }

    suspend fun upload(file: PickedFile, onProgress: (Long, Long) -> Unit): Photo {
        if (file.size <= 0) throw IllegalArgumentException("${file.name}: unknown or empty file")
        if (file.size > Crypto.MAX_FILE_BYTES) throw IllegalArgumentException("${file.name} is larger than 2 GB")

        val id = UUID.randomUUID().toString()
        val (fileKey, wrappedKey) = Crypto.createFileKey(masterKey, id)
        val media = withContext(Dispatchers.IO) { MediaInspector.inspect(context, file) }
        val meta = ItemMeta(
            name = file.name.take(255),
            type = file.type,
            size = file.size,
            lastModified = file.lastModified,
            width = media.width,
            height = media.height,
            kind = media.kind,
            takenAt = media.takenAt,
            duration = media.duration,
        )
        val count = ((file.size + Crypto.CHUNK_SIZE - 1) / Crypto.CHUNK_SIZE).toInt()
        val total = file.size + (media.thumbnail?.size ?: 0)
        var progress = 0L
        val uploaded = mutableListOf<String>()
        onProgress(0, total)

        try {
            val thumbId = media.thumbnail?.let { thumb ->
                api.uploadBlob(Crypto.sealBlob(fileKey, thumb, Crypto.Aad.thumb(id))).also {
                    uploaded += it
                    progress += thumb.size
                    onProgress(progress, total)
                }
            }
            val chunks = mutableListOf<String>()
            withContext(Dispatchers.IO) {
                context.contentResolver.openInputStream(file.uri)?.use { input ->
                    val buffer = ByteArray(Crypto.CHUNK_SIZE)
                    for (index in 0 until count) {
                        ensureActive()
                        val expected = minOf(Crypto.CHUNK_SIZE.toLong(), file.size - index.toLong() * Crypto.CHUNK_SIZE).toInt()
                        val read = input.readFully(buffer, expected)
                        if (read != expected) throw IllegalStateException("${file.name} changed while uploading")
                        val sealed = Crypto.sealBlob(fileKey, buffer, Crypto.Aad.chunk(id, index, count), read)
                        val assetId = api.uploadBlob(sealed)
                        uploaded += assetId
                        chunks += assetId
                        progress += read
                        onProgress(progress, total)
                    }
                } ?: throw IllegalStateException("Could not read ${file.name}")
            }
            val body = JSONObject()
                .put("id", id)
                .put("key", wrappedKey.toJson())
                .put("meta", Crypto.seal(fileKey, meta.toJson().toString().toByteArray(), Crypto.Aad.meta(id)).toJson())
                .put("thumb", thumbId ?: JSONObject.NULL)
                .put("chunks", JSONArray(chunks))
            val item = api.createItem(body)
            media.thumbnail?.let { bytes -> BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { thumbnails.put(id, it) } }
            return Photo(item, meta, fileKey, favorite = false)
        } catch (error: Throwable) {
            withContext(NonCancellable) { runCatching { api.discard(uploaded) } }
            throw error
        }
    }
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
