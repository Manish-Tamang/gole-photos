package com.manishtamang.golephotos.data

import android.media.MediaDataSource
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking

class EncryptedMediaSource(private val vault: Vault, private val photo: Photo) : MediaDataSource() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val chunks = LinkedHashMap<Int, Deferred<ByteArray>>(16, 0.75f, true)
    private val count = photo.item.chunks.size

    private fun load(index: Int): Deferred<ByteArray> = synchronized(chunks) {
        chunks.getOrPut(index) { scope.async { vault.chunk(photo, index) } }.also { trim() }
    }

    private fun prefetch(index: Int) = synchronized(chunks) {
        if (index < count && !chunks.containsKey(index)) {
            chunks[index] = scope.async { vault.chunk(photo, index) }
            trim()
        }
    }

    private fun trim() {
        val extra = chunks.size - KEEP
        if (extra <= 0) return
        val victims = chunks.keys.filter { it != 0 && it != count - 1 }.take(extra)
        for (key in victims) chunks.remove(key)?.cancel()
    }

    override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int {
        if (position >= photo.meta.size) return -1
        if (size == 0) return 0
        val index = (position / Crypto.CHUNK_SIZE).toInt()
        val pending = load(index)
        for (ahead in 1..AHEAD) prefetch(index + ahead)
        val data = try {
            runBlocking { pending.await() }
        } catch (error: Exception) {
            synchronized(chunks) { if (chunks[index] === pending) chunks.remove(index) }
            throw IOException("Could not load part of this video", error)
        }
        val start = (position - index.toLong() * Crypto.CHUNK_SIZE).toInt()
        val length = minOf(size, data.size - start)
        if (length <= 0) return -1
        System.arraycopy(data, start, buffer, offset, length)
        return length
    }

    override fun getSize(): Long = photo.meta.size

    override fun close() {
        scope.cancel()
        synchronized(chunks) { chunks.clear() }
    }

    private companion object {
        const val AHEAD = 3
        const val KEEP = 12
    }
}
