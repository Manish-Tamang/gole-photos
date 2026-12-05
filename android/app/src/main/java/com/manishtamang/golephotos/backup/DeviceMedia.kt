package com.manishtamang.golephotos.backup

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import com.manishtamang.golephotos.data.PickedFile

enum class MediaAccess { Full, Partial, None }

data class DeviceFolder(val id: String, val name: String, val count: Int, val bytes: Long, val camera: Boolean)

data class DeviceItem(
    val mediaId: Long,
    val uri: Uri,
    val name: String,
    val type: String,
    val size: Long,
    val modified: Long,
    val takenAt: Long?,
    val folderId: String,
) {
    val ledgerKey: String get() = "$mediaId:$size:$modified"
    val matchKey: String get() = "$name|$size"

    fun toPicked() = PickedFile(uri, name, type, size, modified)
}

object DeviceMedia {
    val permissions: Array<String>
        get() = when {
            Build.VERSION.SDK_INT >= 34 -> arrayOf(
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED,
                Manifest.permission.ACCESS_MEDIA_LOCATION,
            )
            Build.VERSION.SDK_INT >= 33 -> arrayOf(
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_MEDIA_VIDEO,
                Manifest.permission.ACCESS_MEDIA_LOCATION,
            )
            Build.VERSION.SDK_INT >= 29 -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION)
            else -> arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        }

    private fun granted(context: Context, permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    fun access(context: Context): MediaAccess = when {
        Build.VERSION.SDK_INT >= 33 && granted(context, Manifest.permission.READ_MEDIA_IMAGES) -> MediaAccess.Full
        Build.VERSION.SDK_INT >= 34 && granted(context, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) -> MediaAccess.Partial
        Build.VERSION.SDK_INT < 33 && granted(context, Manifest.permission.READ_EXTERNAL_STORAGE) -> MediaAccess.Full
        else -> MediaAccess.None
    }

    private val filesUri: Uri get() = MediaStore.Files.getContentUri("external")

    private const val SELECTION =
        "(${MediaStore.Files.FileColumns.MEDIA_TYPE} = ${MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE} OR " +
            "${MediaStore.Files.FileColumns.MEDIA_TYPE} = ${MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO}) AND " +
            "${MediaStore.MediaColumns.SIZE} > 0"

    private fun isCamera(name: String?, path: String?): Boolean =
        path?.startsWith("DCIM/Camera", ignoreCase = true) == true || name.equals("Camera", ignoreCase = true)

    fun folders(context: Context): List<DeviceFolder> {
        if (access(context) == MediaAccess.None) return emptyList()
        val columns = mutableListOf(
            MediaStore.MediaColumns.BUCKET_ID,
            MediaStore.MediaColumns.BUCKET_DISPLAY_NAME,
            MediaStore.MediaColumns.SIZE,
        )
        if (Build.VERSION.SDK_INT >= 29) columns += MediaStore.MediaColumns.RELATIVE_PATH
        data class Tally(var name: String, var count: Int = 0, var bytes: Long = 0, var camera: Boolean = false)
        val tallies = linkedMapOf<String, Tally>()
        context.contentResolver.query(filesUri, columns.toTypedArray(), SELECTION, null, null)?.use { cursor ->
            val idColumn = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.BUCKET_ID)
            val nameColumn = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.BUCKET_DISPLAY_NAME)
            val sizeColumn = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
            val pathColumn = if (Build.VERSION.SDK_INT >= 29) cursor.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH) else -1
            while (cursor.moveToNext()) {
                val id = cursor.getString(idColumn) ?: continue
                val name = cursor.getString(nameColumn) ?: "Other"
                val path = if (pathColumn >= 0) cursor.getString(pathColumn) else null
                val tally = tallies.getOrPut(id) { Tally(name) }
                tally.count++
                tally.bytes += cursor.getLong(sizeColumn)
                if (isCamera(name, path)) tally.camera = true
            }
        }
        return tallies.map { (id, tally) -> DeviceFolder(id, tally.name, tally.count, tally.bytes, tally.camera) }
            .sortedWith(compareByDescending<DeviceFolder> { it.camera }.thenByDescending { it.count })
    }

    fun items(context: Context, folderIds: Set<String>): List<DeviceItem> {
        if (folderIds.isEmpty() || access(context) == MediaAccess.None) return emptyList()
        val columns = arrayOf(
            MediaStore.MediaColumns._ID,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.MIME_TYPE,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.DATE_MODIFIED,
            MediaStore.MediaColumns.DATE_TAKEN,
            MediaStore.MediaColumns.BUCKET_ID,
            MediaStore.Files.FileColumns.MEDIA_TYPE,
        )
        val locationAllowed = Build.VERSION.SDK_INT >= 29 && granted(context, Manifest.permission.ACCESS_MEDIA_LOCATION)
        val out = mutableListOf<DeviceItem>()
        context.contentResolver.query(
            filesUri,
            columns,
            SELECTION,
            null,
            "${MediaStore.MediaColumns.DATE_MODIFIED} DESC",
        )?.use { cursor ->
            val id = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
            val name = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
            val mime = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
            val size = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
            val modified = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)
            val taken = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_TAKEN)
            val bucket = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.BUCKET_ID)
            val kind = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.MEDIA_TYPE)
            while (cursor.moveToNext()) {
                val folder = cursor.getString(bucket) ?: continue
                if (folder !in folderIds) continue
                val mediaId = cursor.getLong(id)
                val video = cursor.getInt(kind) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO
                val base = if (video) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                var uri = ContentUris.withAppendedId(base, mediaId)
                if (locationAllowed) uri = runCatching { MediaStore.setRequireOriginal(uri) }.getOrDefault(uri)
                out += DeviceItem(
                    mediaId = mediaId,
                    uri = uri,
                    name = cursor.getString(name) ?: "Untitled",
                    type = cursor.getString(mime) ?: if (video) "video/mp4" else "image/jpeg",
                    size = cursor.getLong(size),
                    modified = cursor.getLong(modified) * 1000,
                    takenAt = if (cursor.isNull(taken)) null else cursor.getLong(taken).takeIf { it > 0 },
                    folderId = folder,
                )
            }
        }
        return out
    }
}
