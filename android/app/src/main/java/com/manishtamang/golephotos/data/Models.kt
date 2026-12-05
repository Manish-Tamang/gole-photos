package com.manishtamang.golephotos.data

import java.time.Instant
import javax.crypto.SecretKey
import org.json.JSONArray
import org.json.JSONObject

data class Sealed(val iv: String, val data: String) {
    fun toJson(): JSONObject = JSONObject().put("iv", iv).put("data", data)

    companion object {
        fun from(json: JSONObject) = Sealed(json.getString("iv"), json.getString("data"))
    }
}

data class VaultItem(
    val id: String,
    val createdAt: String,
    val key: Sealed,
    val meta: Sealed,
    val flags: Sealed?,
    val thumb: String?,
    val chunks: List<String>,
) {
    companion object {
        fun from(json: JSONObject): VaultItem {
            val chunks = json.getJSONArray("chunks")
            return VaultItem(
                id = json.getString("id"),
                createdAt = json.getString("createdAt"),
                key = Sealed.from(json.getJSONObject("key")),
                meta = Sealed.from(json.getJSONObject("meta")),
                flags = json.optJSONObject("flags")?.let(Sealed::from),
                thumb = json.optNullableString("thumb"),
                chunks = List(chunks.length()) { chunks.getString(it) },
            )
        }
    }
}

data class ItemMeta(
    val name: String,
    val type: String,
    val size: Long,
    val lastModified: Long,
    val width: Int?,
    val height: Int?,
    val kind: String?,
    val takenAt: Long?,
    val duration: Double?,
) {
    fun toJson(): JSONObject = JSONObject()
        .put("name", name)
        .put("type", type)
        .put("size", size)
        .put("lastModified", lastModified)
        .put("width", width ?: JSONObject.NULL)
        .put("height", height ?: JSONObject.NULL)
        .put("kind", kind ?: JSONObject.NULL)
        .put("takenAt", takenAt ?: JSONObject.NULL)
        .put("duration", duration ?: JSONObject.NULL)

    companion object {
        fun from(json: JSONObject) = ItemMeta(
            name = json.optString("name", "Untitled"),
            type = json.optString("type", "application/octet-stream"),
            size = json.optLong("size"),
            lastModified = json.optLong("lastModified"),
            width = json.optNullableNumber("width")?.toInt(),
            height = json.optNullableNumber("height")?.toInt(),
            kind = json.optNullableString("kind"),
            takenAt = json.optNullableNumber("takenAt")?.toLong(),
            duration = json.optNullableNumber("duration"),
        )
    }
}

data class Photo(
    val item: VaultItem,
    val meta: ItemMeta,
    val fileKey: SecretKey,
    val favorite: Boolean,
) {
    val id: String get() = item.id

    val isVideo: Boolean get() = meta.kind?.let { it == "video" } ?: meta.type.startsWith("video/")

    val capturedAt: Long =
        meta.takenAt ?: meta.lastModified.takeIf { it > 0 } ?: Instant.parse(item.createdAt).toEpochMilli()
}

fun JSONObject.optNullableString(name: String): String? =
    if (isNull(name)) null else optString(name).takeIf { it.isNotEmpty() }

fun JSONObject.optNullableNumber(name: String): Double? =
    if (isNull(name)) null else optDouble(name).takeIf { !it.isNaN() }

fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }
