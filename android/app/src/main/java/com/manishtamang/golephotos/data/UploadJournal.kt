package com.manishtamang.golephotos.data

import android.content.Context
import java.io.File
import org.json.JSONObject

data class UploadState(
    val id: String,
    val key: Sealed,
    val size: Long,
    val thumbDone: Boolean,
    val thumb: String?,
    val parts: Map<Int, String>,
) {
    val assets: List<String> get() = listOfNotNull(thumb) + parts.values

    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("key", key.toJson())
        .put("size", size)
        .put("thumbDone", thumbDone)
        .put("thumb", thumb ?: JSONObject.NULL)
        .put("parts", JSONObject().apply { parts.forEach { (index, id) -> put(index.toString(), id) } })

    companion object {
        fun from(json: JSONObject): UploadState {
            val parts = json.optJSONObject("parts")?.let { map ->
                map.keys().asSequence().associate { it.toInt() to map.getString(it) }
            } ?: json.optJSONArray("chunks")?.let { list ->
                (0 until list.length()).associateWith { list.getString(it) }
            }.orEmpty()
            return UploadState(
                id = json.getString("id"),
                key = Sealed.from(json.getJSONObject("key")),
                size = json.getLong("size"),
                thumbDone = json.optBoolean("thumbDone"),
                thumb = json.optString("thumb").takeIf { !json.isNull("thumb") && it.isNotEmpty() },
                parts = parts,
            )
        }
    }
}

class UploadJournal private constructor(private val file: File) {
    val name: String get() = file.name

    fun read(): UploadState? = runCatching { UploadState.from(JSONObject(file.readText())) }.getOrNull()

    fun write(state: UploadState) {
        val temp = File(file.parentFile, "${file.name}.tmp")
        temp.writeText(state.toJson().toString())
        if (!temp.renameTo(file)) {
            file.writeText(state.toJson().toString())
            temp.delete()
        }
    }

    fun exists(): Boolean = file.exists()

    fun clear() {
        file.delete()
    }

    companion object {
        private fun dir(context: Context) = File(context.filesDir, "uploads").apply { mkdirs() }

        fun fileName(key: String): String = key.replace(Regex("[^A-Za-z0-9_-]"), "_")

        fun of(context: Context, key: String) = UploadJournal(File(dir(context), fileName(key)))

        fun all(context: Context): List<UploadJournal> =
            dir(context).listFiles { file -> file.isFile && !file.name.endsWith(".tmp") }
                ?.map(::UploadJournal)
                .orEmpty()

        fun clearAll(context: Context) {
            dir(context).listFiles()?.forEach { it.delete() }
        }
    }
}
