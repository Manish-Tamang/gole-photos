package com.manishtamang.golephotos.data

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class ApiException(val status: Int, message: String) : IOException(message) {
    val sessionExpired: Boolean get() = status == 401
}

data class Profile(val email: String, val name: String, val image: String?)

class Api(baseUrl: String, @Volatile var token: String? = null) {
    private val base = baseUrl.trimEnd('/')

    private fun connect(url: String, method: String, auth: Boolean): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 20_000
            readTimeout = 120_000
            useCaches = false
            setRequestProperty("Accept", "application/json")
            if (auth) token?.let { setRequestProperty("Authorization", "Bearer $it") }
        }

    private fun HttpURLConnection.send(contentType: String, body: ByteArray) {
        doOutput = true
        setRequestProperty("Content-Type", contentType)
        setFixedLengthStreamingMode(body.size)
        outputStream.use { it.write(body) }
    }

    private fun HttpURLConnection.readJson(): JSONObject {
        val code = responseCode
        val stream = if (code in 200..299) inputStream else errorStream
        val text = stream?.use { it.readBytes().decodeToString() }.orEmpty()
        val json = runCatching { JSONObject(text) }.getOrNull()
        if (code !in 200..299) {
            val message = json?.optString("error")?.takeIf { it.isNotEmpty() }
                ?: json?.optString("message")?.takeIf { it.isNotEmpty() }
                ?: "Request failed ($code)"
            throw ApiException(code, message)
        }
        return json ?: JSONObject()
    }

    private suspend fun call(
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        auth: Boolean = true,
    ): JSONObject = withContext(Dispatchers.IO) {
        val connection = connect("$base$path", method, auth)
        try {
            if (body != null) connection.send("application/json", body.toString().toByteArray())
            connection.readJson()
        } finally {
            connection.disconnect()
        }
    }

    suspend fun googleClientId(): String = call("/api/mobile/config", auth = false).getString("googleClientId")

    suspend fun signInWithGoogle(idToken: String): String = withContext(Dispatchers.IO) {
        val connection = connect("$base/api/auth/sign-in/social", "POST", auth = false)
        try {
            val body = JSONObject().put("provider", "google").put("idToken", JSONObject().put("token", idToken))
            connection.send("application/json", body.toString().toByteArray())
            connection.readJson()
            connection.getHeaderField("set-auth-token") ?: throw ApiException(500, "The server did not return a session")
        } finally {
            connection.disconnect()
        }
    }

    suspend fun signOut() {
        call("/api/auth/sign-out", "POST", JSONObject())
    }

    suspend fun me(): Profile {
        val json = call("/api/mobile/me")
        val image = if (json.isNull("image")) null else json.optString("image").takeIf { it.startsWith("https://") }
        return Profile(json.getString("email"), json.optString("name"), image)
    }

    suspend fun libraryKey(): ByteArray = Crypto.fromBase64(call("/api/mobile/key").getString("key"))

    suspend fun items(before: VaultItem?): Pair<List<VaultItem>, Boolean> {
        val query = before?.let {
            "?beforeCreatedAt=${URLEncoder.encode(it.createdAt, "UTF-8")}&beforeId=${URLEncoder.encode(it.id, "UTF-8")}"
        }.orEmpty()
        val json = call("/api/mobile/items$query")
        return json.getJSONArray("items").objects().map(VaultItem::from) to json.optBoolean("hasMore")
    }

    suspend fun createItem(body: JSONObject): VaultItem = VaultItem.from(call("/api/mobile/items", "POST", body))

    suspend fun deleteItem(id: String) {
        call("/api/mobile/items/$id", "DELETE")
    }

    suspend fun setFlags(id: String, flags: Sealed) {
        call("/api/mobile/items/$id/flags", "PUT", flags.toJson())
    }

    suspend fun discard(assetIds: List<String>) {
        if (assetIds.isEmpty()) return
        call("/api/mobile/discard", "POST", JSONObject().put("assetIds", JSONArray(assetIds)))
    }

    suspend fun uploadBlob(bytes: ByteArray): String = withContext(Dispatchers.IO) {
        val connection = connect("$base/api/blob", "POST", auth = true)
        try {
            connection.send("application/octet-stream", bytes)
            connection.readJson().getString("assetId")
        } finally {
            connection.disconnect()
        }
    }

    suspend fun download(url: String): ByteArray = withContext(Dispatchers.IO) {
        val connection = connect(url, "GET", auth = false)
        try {
            val code = connection.responseCode
            if (code !in 200..299) throw ApiException(code, "Download failed ($code)")
            connection.inputStream.use { it.readBytes() }
        } finally {
            connection.disconnect()
        }
    }
}
