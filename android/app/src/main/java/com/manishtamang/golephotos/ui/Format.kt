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
