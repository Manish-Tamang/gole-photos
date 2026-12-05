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
    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("createdAt", createdAt)
        .put("key", key.toJson())
        .put("meta", meta.toJson())
        .put("flags", flags?.toJson() ?: JSONObject.NULL)
        .put("thumb", thumb ?: JSONObject.NULL)
        .put("chunks", JSONArray(chunks))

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

data class ItemFlags(
    val favorite: Boolean = false,
    val archived: Boolean = false,
    val trashedAt: Long? = null,
    val albums: List<String> = emptyList(),
    private val raw: String = "{}",
) {
    fun toJson(): JSONObject {
        val json = runCatching { JSONObject(raw) }.getOrDefault(JSONObject())
        json.put("favorite", favorite)
        if (archived) json.put("archived", true) else json.remove("archived")
        if (trashedAt != null) json.put("trashedAt", trashedAt) else json.remove("trashedAt")
        if (albums.isNotEmpty()) json.put("albums", JSONArray(albums)) else json.remove("albums")
        return json
    }

    companion object {
        fun from(json: JSONObject): ItemFlags {
            val albums = json.optJSONArray("albums")
            return ItemFlags(
                favorite = json.optBoolean("favorite"),
                archived = json.optBoolean("archived"),
                trashedAt = json.optNullableNumber("trashedAt")?.toLong(),
                albums = albums?.let { list -> List(list.length()) { list.optString(it).trim() } }
                    ?.filter { it.isNotEmpty() }?.distinct().orEmpty(),
                raw = json.toString(),
            )
        }
    }
}

data class Photo(
    val item: VaultItem,
    val meta: ItemMeta,
    val fileKey: SecretKey,
    val flags: ItemFlags,
) {
    val id: String get() = item.id

    val favorite: Boolean get() = flags.favorite

    val trashed: Boolean get() = flags.trashedAt != null

    val inLibrary: Boolean get() = !flags.archived && !trashed

    val isVideo: Boolean get() = meta.kind?.let { it == "video" } ?: meta.type.startsWith("video/")

    val uploadedAt: Long = runCatching { Instant.parse(item.createdAt).toEpochMilli() }.getOrDefault(0L)

    val capturedAt: Long =
        meta.takenAt ?: Dates.fromName(meta.name) ?: meta.lastModified.takeIf { it > 0 } ?: uploadedAt

    val isScreenshot: Boolean get() = meta.name.contains("screenshot", ignoreCase = true)

    companion object {
        val newestFirst: Comparator<Photo> = compareByDescending<Photo> { it.capturedAt }.thenByDescending { it.meta.name }
    }
}

fun JSONObject.optNullableString(name: String): String? =
    if (isNull(name)) null else optString(name).takeIf { it.isNotEmpty() }

fun JSONObject.optNullableNumber(name: String): Double? =
    if (isNull(name)) null else optDouble(name).takeIf { !it.isNaN() }

fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }
