package com.manishtamang.golephotos.backup

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.provider.MediaStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class BackupJobService : JobService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var work: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        work = scope.launch {
            Backup.run(applicationContext)
            if (params.jobId == BackupScheduler.NEW_MEDIA) BackupScheduler.schedule(applicationContext)
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        work?.cancel()
        return true
    }
}

object BackupScheduler {
    const val NEW_MEDIA = 4101
    private const val PERIODIC = 4102
    private const val SIX_HOURS = 6 * 60 * 60 * 1000L

    fun schedule(context: Context) {
        val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
        val settings = BackupSettings(context)
        if (!settings.enabled) {
            scheduler.cancel(NEW_MEDIA)
            scheduler.cancel(PERIODIC)
            return
        }
        val network = if (settings.wifiOnly) JobInfo.NETWORK_TYPE_UNMETERED else JobInfo.NETWORK_TYPE_ANY
        val component = ComponentName(context, BackupJobService::class.java)
        runCatching {
            scheduler.schedule(
                JobInfo.Builder(NEW_MEDIA, component)
                    .addTriggerContentUri(JobInfo.TriggerContentUri(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS))
                    .addTriggerContentUri(JobInfo.TriggerContentUri(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, JobInfo.TriggerContentUri.FLAG_NOTIFY_FOR_DESCENDANTS))
                    .setTriggerContentUpdateDelay(10_000)
                    .setTriggerContentMaxDelay(120_000)
                    .setRequiredNetworkType(network)
                    .build(),
            )
        }
        val periodic = scheduler.getPendingJob(PERIODIC)
        if (periodic == null || periodic.networkType != network) {
            runCatching {
                scheduler.schedule(
                    JobInfo.Builder(PERIODIC, component)
                        .setPeriodic(SIX_HOURS)
                        .setPersisted(true)
                        .setRequiredNetworkType(network)
                        .build(),
                )
            }
        }
    }
}
