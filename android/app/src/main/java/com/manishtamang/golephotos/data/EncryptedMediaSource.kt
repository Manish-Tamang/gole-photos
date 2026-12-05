package com.manishtamang.golephotos.data

import android.media.MediaDataSource
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking

class EncryptedMediaSource(private val vault: Vault, private val photo: Photo) : MediaDataSource() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val chunks = ConcurrentHashMap<Int, Deferred<ByteArray>>()
    private val count = photo.item.chunks.size

    private fun load(index: Int): Deferred<ByteArray> =
        chunks.computeIfAbsent(index) { scope.async { vault.chunk(photo, index) } }

    private fun keepAround(index: Int) {
        for (key in chunks.keys) {
            if (key == 0 || key == count - 1) continue
            if (key < index - 1 || key > index + AHEAD) chunks.remove(key)?.cancel()
        }
        for (ahead in 1..AHEAD) if (index + ahead < count) load(index + ahead)
    }

    override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int {
        if (position >= photo.meta.size) return -1
        if (size == 0) return 0
        val index = (position / Crypto.CHUNK_SIZE).toInt()
        val data = try {
            runBlocking { load(index).await() }
        } catch (error: Exception) {
            chunks.remove(index)
            throw IOException("Could not load part of this video", error)
        }
        keepAround(index)
        val start = (position - index.toLong() * Crypto.CHUNK_SIZE).toInt()
        val length = minOf(size, data.size - start)
        if (length <= 0) return -1
        System.arraycopy(data, start, buffer, offset, length)
        return length
    }

    override fun getSize(): Long = photo.meta.size

    override fun close() {
        scope.cancel()
        chunks.clear()
    }

    private companion object {
        const val AHEAD = 2
    }
}
