package com.manishtamang.golephotos.data

import java.time.LocalDateTime
import java.time.ZoneId

object Dates {
    private const val DATE = """((?:19|20)\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])"""
    private val withTime = Regex("""(?<!\d)$DATE[-_ T.]?([01]\d|2[0-3])[-_.]?([0-5]\d)[-_.]?([0-5]\d)""")
    private val dateOnly = Regex("""(?<!\d)$DATE(?!\d)""")
    private val monthFirst = Regex("""(?<!\d)(\d\d)_(\d\d)_((?:19|20)\d\d)[ _]([01]\d|2[0-3])_([0-5]\d)_([0-5]\d)""")
    private val epoch = Regex("""(?<!\d)(1\d{12})(?!\d)""")
    private const val EARLIEST = 946_684_800_000L

    fun fromName(name: String): Long? {
        withTime.find(name)?.takeIf { digitRun(name, it.range.first) <= 17 }?.let { match ->
            val (y, mo, d, h, mi, s) = match.destructured
            at(y.toInt(), mo.toInt(), d.toInt(), h.toInt(), mi.toInt(), s.toInt())?.let { return it }
        }
        dateOnly.find(name)?.let { match ->
            val (y, mo, d) = match.destructured
            at(y.toInt(), mo.toInt(), d.toInt(), 12, 0, 0)?.let { return it }
        }
        monthFirst.find(name)?.let { match ->
            val (a, b, y, h, mi, s) = match.destructured
            val first = a.toInt()
            val second = b.toInt()
            val (month, day) = if (first <= 12) first to second else second to first
            at(y.toInt(), month, day, h.toInt(), mi.toInt(), s.toInt())?.let { return it }
        }
        epoch.find(name)?.let { match ->
            match.groupValues[1].toLong().takeIf(::plausible)?.let { return it }
        }
        return null
    }

    private fun digitRun(name: String, start: Int): Int {
        var end = start
        while (end < name.length && name[end].isDigit()) end++
        return end - start
    }

    private fun at(year: Int, month: Int, day: Int, hour: Int, minute: Int, second: Int): Long? =
        runCatching {
            LocalDateTime.of(year, month, day, hour, minute, second).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        }.getOrNull()?.takeIf(::plausible)

    private fun plausible(time: Long) = time in EARLIEST..(System.currentTimeMillis() + 86_400_000)
}
