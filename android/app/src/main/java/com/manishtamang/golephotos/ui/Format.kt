package com.manishtamang.golephotos.ui

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private val zone: ZoneId get() = ZoneId.systemDefault()
private val sameYear = DateTimeFormatter.ofPattern("EEE, d MMM", Locale.getDefault())
private val otherYear = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.getDefault())
private val full = DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.getDefault())
private val month = DateTimeFormatter.ofPattern("MMM yyyy", Locale.getDefault())
private val longDay = DateTimeFormatter.ofPattern("EEE, d MMM yyyy", Locale.getDefault())
private val clock = DateTimeFormatter.ofPattern("HH:mm", Locale.getDefault())

fun dayOf(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(zone).toLocalDate()

fun dayLabel(day: LocalDate): String {
    val today = LocalDate.now(zone)
    return when {
        day == today -> "Today"
        day == today.minusDays(1) -> "Yesterday"
        day.year == today.year -> day.format(sameYear)
        else -> day.format(otherYear)
    }
}

fun fullDate(millis: Long): String = Instant.ofEpochMilli(millis).atZone(zone).format(full)

fun duration(seconds: Double?): String {
    val total = (seconds ?: 0.0).toLong()
    val hours = total / 3600
    val minutes = (total % 3600) / 60
    val secs = total % 60
    return if (hours > 0) "%d:%02d:%02d".format(hours, minutes, secs) else "%d:%02d".format(minutes, secs)
}

fun monthLabel(millis: Long): String = Instant.ofEpochMilli(millis).atZone(zone).format(month)

fun longDate(millis: Long): String = Instant.ofEpochMilli(millis).atZone(zone).format(longDay)

fun clockTime(millis: Long): String = Instant.ofEpochMilli(millis).atZone(zone).format(clock)

fun bytes(size: Long): String {
    if (size < 1000) return "$size B"
    val units = listOf("KB", "MB", "GB", "TB")
    var value = size / 1000.0
    var unit = 0
    while (value >= 1000 && unit < units.lastIndex) {
        value /= 1000
        unit++
    }
    return if (value >= 100) "%.0f %s".format(value, units[unit]) else "%.1f %s".format(value, units[unit])
}
