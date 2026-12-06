package com.manishtamang.golephotos.backup

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.manishtamang.golephotos.MainActivity
import com.manishtamang.golephotos.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class BackupService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var watch: Job? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        channel(this)
        val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
        val started = runCatching {
            ServiceCompat.startForeground(this, NOTIFICATION, build(Backup.status.value), type)
        }.isSuccess
        if (!started || !Backup.status.value.running) {
            finish()
            return START_NOT_STICKY
        }
        if (watch?.isActive == true) return START_NOT_STICKY
        active = true
        wakeLock = getSystemService(PowerManager::class.java)
            ?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "golephotos:backup")
            ?.apply {
                setReferenceCounted(false)
                acquire(MAX_WAKE)
            }
        val manager = getSystemService(NotificationManager::class.java)
        watch = scope.launch {
            var last = 0L
            Backup.status.collect { status ->
                if (!status.running) {
                    finish()
                    return@collect
                }
                val now = SystemClock.elapsedRealtime()
                if (now - last >= 1_000) {
                    last = now
                    runCatching { manager?.notify(NOTIFICATION, build(status)) }
                }
            }
        }
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        finish()
    }

    override fun onDestroy() {
        active = false
        scope.cancel()
        release()
        super.onDestroy()
    }

    private fun finish() {
        active = false
        watch?.cancel()
        release()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun release() {
        wakeLock?.takeIf { it.isHeld }?.release()
        wakeLock = null
    }

    private fun build(status: BackupStatus) = NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(R.drawable.ic_backup_notification)
        .setContentTitle(
            when {
                status.total <= 0 -> "Preparing backup"
                else -> "Backing up · ${(status.total - status.done).coerceAtLeast(1)} left"
            },
        )
        .setContentText(status.current ?: "Gole Photos")
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(
            PendingIntent.getActivity(
                this,
                0,
                Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ),
        )
        .apply {
            if (status.total > 0) {
                val fraction = ((status.done + status.progress) / status.total).coerceIn(0f, 1f)
                setProgress(1000, (fraction * 1000).toInt().coerceIn(0, 1000), false)
            } else {
                setProgress(0, 0, true)
            }
        }
        .build()

    companion object {
        private const val CHANNEL = "backup"
        private const val NOTIFICATION = 4201
        private const val MAX_WAKE = 3 * 60 * 60 * 1000L

        private fun channel(context: Context) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (manager.getNotificationChannel(CHANNEL) != null) return
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL, "Backup", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Shows backup progress"
                    setShowBadge(false)
                },
            )
        }

        @Volatile
        private var active = false

        fun promote(context: Context) {
            if (active) return
            val app = context.applicationContext
            runCatching { ContextCompat.startForegroundService(app, Intent(app, BackupService::class.java)) }
        }
    }
}
