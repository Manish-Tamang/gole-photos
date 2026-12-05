package com.manishtamang.golephotos.data

import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class DecryptionException(message: String = "Could not decrypt data") : Exception(message)

object Crypto {
    const val CHUNK_SIZE = 3 * 1024 * 1024
    const val MAX_FILE_BYTES = 2L * 1024 * 1024 * 1024

    private const val PREFIX = "encript/v1"
    private const val IV_LENGTH = 12
    private const val TAG_BITS = 128
    private val MAGIC = byteArrayOf(0x45, 0x4e, 0x43, 0x01)
    private val random = SecureRandom()

    object Aad {
        fun key(id: String) = "$PREFIX/key/$id".toByteArray()
        fun meta(id: String) = "$PREFIX/meta/$id".toByteArray()
        fun thumb(id: String) = "$PREFIX/thumb/$id".toByteArray()
        fun flags(id: String) = "$PREFIX/flags/$id".toByteArray()
        fun chunk(id: String, index: Int, count: Int) = "$PREFIX/chunk/$id/$index/$count".toByteArray()
    }

    fun randomBytes(length: Int): ByteArray = ByteArray(length).also(random::nextBytes)

    fun aesKey(raw: ByteArray): SecretKey = SecretKeySpec(raw, "AES")

    fun toBase64(bytes: ByteArray): String = Base64.getEncoder().encodeToString(bytes)

    fun fromBase64(value: String): ByteArray = Base64.getDecoder().decode(value)

    private fun cipher(mode: Int, key: SecretKey, iv: ByteArray, aad: ByteArray): Cipher =
        Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(mode, key, GCMParameterSpec(TAG_BITS, iv))
            updateAAD(aad)
        }

    fun seal(key: SecretKey, plaintext: ByteArray, aad: ByteArray): Sealed {
        val iv = randomBytes(IV_LENGTH)
        val data = cipher(Cipher.ENCRYPT_MODE, key, iv, aad).doFinal(plaintext)
        return Sealed(toBase64(iv), toBase64(data))
    }

    fun open(key: SecretKey, sealed: Sealed, aad: ByteArray): ByteArray = try {
        cipher(Cipher.DECRYPT_MODE, key, fromBase64(sealed.iv), aad).doFinal(fromBase64(sealed.data))
    } catch (error: Exception) {
        throw DecryptionException()
    }

    fun sealBlob(key: SecretKey, plaintext: ByteArray, aad: ByteArray, length: Int = plaintext.size): ByteArray {
        val iv = randomBytes(IV_LENGTH)
        val body = cipher(Cipher.ENCRYPT_MODE, key, iv, aad).doFinal(plaintext, 0, length)
        return MAGIC + iv + body
    }

    fun openBlob(key: SecretKey, blob: ByteArray, aad: ByteArray): ByteArray {
        if (blob.size < MAGIC.size + IV_LENGTH || !MAGIC.indices.all { blob[it] == MAGIC[it] }) {
            throw DecryptionException("Unknown blob format")
        }
        val iv = blob.copyOfRange(MAGIC.size, MAGIC.size + IV_LENGTH)
        val start = MAGIC.size + IV_LENGTH
        return try {
            cipher(Cipher.DECRYPT_MODE, key, iv, aad).doFinal(blob, start, blob.size - start)
        } catch (error: Exception) {
            throw DecryptionException()
        }
    }

    fun unwrapFileKey(masterKey: SecretKey, wrapped: Sealed, itemId: String): SecretKey =
        aesKey(open(masterKey, wrapped, Aad.key(itemId)))

    fun createFileKey(masterKey: SecretKey, itemId: String): Pair<SecretKey, Sealed> {
        val raw = randomBytes(32)
        return aesKey(raw) to seal(masterKey, raw, Aad.key(itemId))
    }
}
