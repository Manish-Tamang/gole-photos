package com.manishtamang.golephotos.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.OpenableColumns
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import kotlin.math.max
import kotlin.math.roundToInt

data class PickedFile(val uri: Uri, val name: String, val type: String, val size: Long, val lastModified: Long)

data class MediaInfo(
    val kind: String,
    val width: Int?,
    val height: Int?,
    val duration: Double?,
    val takenAt: Long?,
    val thumbnail: ByteArray?,
)

object MediaInspector {
    private const val THUMB_EDGE = 480

    fun describe(context: Context, uri: Uri): PickedFile {
        val resolver = context.contentResolver
        var name = "Untitled"
        var size = -1L
        var modified = 0L
        resolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { name = cursor.getString(it) ?: name }
                cursor.getColumnIndex(OpenableColumns.SIZE).takeIf { it >= 0 && !cursor.isNull(it) }?.let { size = cursor.getLong(it) }
                cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED).takeIf { it >= 0 && !cursor.isNull(it) }
                    ?.let { modified = cursor.getLong(it) * 1000 }
            }
        }
        val type = resolver.getType(uri) ?: "application/octet-stream"
        return PickedFile(uri, name, type, size, if (modified > 0) modified else System.currentTimeMillis())
    }

    fun inspect(context: Context, file: PickedFile): MediaInfo =
        if (file.type.startsWith("video/")) inspectVideo(context, file) else inspectImage(context, file)

    private fun validTime(time: Long?): Long? =
        time?.takeIf { it > 0 && it < System.currentTimeMillis() + 86_400_000 }

    private fun parse(pattern: String, value: String?, utc: Boolean): Long? {
        if (value.isNullOrBlank()) return null
        return runCatching {
            SimpleDateFormat(pattern, Locale.US).apply { if (utc) timeZone = TimeZone.getTimeZone("UTC") }.parse(value.trim())?.time
        }.getOrNull()
    }

    private fun inspectImage(context: Context, file: PickedFile): MediaInfo {
        val resolver = context.contentResolver
        val exif = runCatching { resolver.openInputStream(file.uri)?.use { ExifInterface(it) } }.getOrNull()
        val orientation = exif?.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            ?: ExifInterface.ORIENTATION_NORMAL
        val takenAt = listOf(
            ExifInterface.TAG_DATETIME_ORIGINAL,
            ExifInterface.TAG_DATETIME_DIGITIZED,
            ExifInterface.TAG_DATETIME,
        ).firstNotNullOfOrNull { validTime(parse("yyyy:MM:dd HH:mm:ss", exif?.getAttribute(it), utc = false)) }

        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(file.uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            return MediaInfo("image", null, null, null, takenAt, null)
        }
        val transposed = orientation in setOf(5, 6, 7, 8)
        val width = if (transposed) bounds.outHeight else bounds.outWidth
        val height = if (transposed) bounds.outWidth else bounds.outHeight

        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= THUMB_EDGE) sample *= 2
        val decoded = resolver.openInputStream(file.uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        }
        val thumbnail = decoded?.let { encodeThumbnail(orient(it, orientation)) }
        return MediaInfo("image", width, height, null, takenAt, thumbnail)
    }

    private fun inspectVideo(context: Context, file: PickedFile): MediaInfo {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(context, file.uri)
            val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
            val rawWidth = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull()
            val rawHeight = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull()
            val sideways = rotation == 90 || rotation == 270
            val width = if (sideways) rawHeight else rawWidth
            val height = if (sideways) rawWidth else rawHeight
            val durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
            val takenAt = validTime(parse("yyyyMMdd'T'HHmmss.SSS'Z'", retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE), utc = true))
            val at = minOf(1_000_000L, (durationMs ?: 0L) * 100)
            val frame = if (Build.VERSION.SDK_INT >= 27) {
                retriever.getScaledFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, THUMB_EDGE, THUMB_EDGE)
            } else {
                retriever.getFrameAtTime(at, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            }
            MediaInfo("video", width, height, durationMs?.let { it / 1000.0 }, takenAt, frame?.let(::encodeThumbnail))
        } catch (error: Exception) {
            MediaInfo("video", null, null, null, null, null)
        } finally {
            retriever.release()
        }
    }

    fun orient(bitmap: Bitmap, orientation: Int): Bitmap {
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1f, 1f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.setScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.setRotate(90f); matrix.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90f)
            ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.setRotate(-90f); matrix.postScale(-1f, 1f) }
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(-90f)
            else -> return bitmap
        }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    }

    private fun encodeThumbnail(source: Bitmap): ByteArray {
        val scale = minOf(1f, THUMB_EDGE.toFloat() / max(source.width, source.height))
        val bitmap = if (scale < 1f) {
            Bitmap.createScaledBitmap(source, max(1, (source.width * scale).roundToInt()), max(1, (source.height * scale).roundToInt()), true)
        } else {
            source
        }
        val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP
        return ByteArrayOutputStream().use { out ->
            bitmap.compress(format, 80, out)
            out.toByteArray()
        }
    }
}
