package com.manishtamang.golephotos.backup

import android.content.Context
import com.manishtamang.golephotos.data.UploadJournal
import java.io.File

class BackupSettings(private val context: Context) {
    private val prefs = context.getSharedPreferences("backup", Context.MODE_PRIVATE)
    private val ledgerFile = File(context.filesDir, "backup-ledger.txt")

    var enabled: Boolean
        get() = prefs.getBoolean(ENABLED, false)
        set(value) = prefs.edit().putBoolean(ENABLED, value).apply()

    var wifiOnly: Boolean
        get() = prefs.getBoolean(WIFI_ONLY, true)
        set(value) = prefs.edit().putBoolean(WIFI_ONLY, value).apply()

    var folders: Set<String>?
        get() = prefs.getStringSet(FOLDERS, null)?.toSet()
        set(value) {
            if (value == null) prefs.edit().remove(FOLDERS).apply() else prefs.edit().putStringSet(FOLDERS, value).apply()
        }

    fun folderIds(available: List<DeviceFolder>): Set<String> =
        folders ?: available.filter { it.camera }.map { it.id }.toSet()

    @Synchronized
    fun ledger(): MutableSet<String> =
        runCatching { ledgerFile.readLines().filter { it.isNotBlank() }.toHashSet() }.getOrDefault(hashSetOf())

    @Synchronized
    fun record(key: String) {
        runCatching { ledgerFile.appendText("$key\n") }
    }

    fun clear() {
        prefs.edit().clear().apply()
        ledgerFile.delete()
        UploadJournal.clearAll(context)
    }

    private companion object {
        const val ENABLED = "enabled"
        const val WIFI_ONLY = "wifi_only"
        const val FOLDERS = "folders"
    }
}
