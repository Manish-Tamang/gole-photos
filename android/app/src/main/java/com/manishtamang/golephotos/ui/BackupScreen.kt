package com.manishtamang.golephotos.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.backup.Backup
import com.manishtamang.golephotos.backup.DeviceFolder
import com.manishtamang.golephotos.backup.DeviceMedia
import com.manishtamang.golephotos.backup.MediaAccess
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private data class Pending(val count: Int, val bytes: Long)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BackupScreen(vm: GoleViewModel) {
    val context = LocalContext.current
    val status by Backup.status.collectAsState()
    var access by remember { mutableStateOf(DeviceMedia.access(context)) }
    var reload by remember { mutableIntStateOf(0) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    androidx.compose.runtime.DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                access = DeviceMedia.access(context)
                reload++
            }
        }
        lifecycle.addObserver(observer)
        onDispose { lifecycle.removeObserver(observer) }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        access = DeviceMedia.access(context)
        reload++
    }
    val folders by produceState<List<DeviceFolder>?>(null, access, reload) {
        value = withContext(Dispatchers.IO) { DeviceMedia.folders(context) }
    }
    var chosen by remember { mutableStateOf<Set<String>?>(null) }
    LaunchedEffect(folders) {
        folders?.let { if (chosen == null) chosen = vm.backup.folderIds(it) }
    }
    val pending by produceState<Pending?>(null, chosen, vm.photos, status.done, reload) {
        val ids = chosen ?: return@produceState
        value = withContext(Dispatchers.IO) {
            val ledger = vm.backup.ledger()
            val known = vm.photos.mapTo(hashSetOf()) { "${it.meta.name}|${it.meta.size}" }
            val items = DeviceMedia.items(context, ids).filter { it.ledgerKey !in ledger && it.matchKey !in known }
            Pending(items.size, items.sumOf { it.size })
        }
    }

    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    val askNotifications = Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED

    fun toggle(on: Boolean) {
        if (on && access == MediaAccess.None) {
            permission.launch(
                if (askNotifications) DeviceMedia.permissions + Manifest.permission.POST_NOTIFICATIONS else DeviceMedia.permissions,
            )
            Toast.makeText(context, "Check the count below, then turn backup on", Toast.LENGTH_LONG).show()
        } else {
            if (on && askNotifications) notifications.launch(Manifest.permission.POST_NOTIFICATIONS)
            vm.setBackup(on)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { IconButton(onClick = { vm.back() }) { Icon(Symbols.ArrowBack, "Back") } },
                title = { Text("Backup") },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        LazyColumn(Modifier.fillMaxSize().padding(padding).padding(horizontal = 16.dp)) {
            item {
                Card(
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                ) {
                    Column(Modifier.padding(20.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(backupIcon(vm.backupEnabled, status), null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(Modifier.width(14.dp))
                            Column(Modifier.weight(1f)) {
                                Text("Backup", style = MaterialTheme.typography.titleLarge)
                                Text(
                                    if (vm.backupEnabled) backupLine(status) else "Off. Photos on this phone aren't saved to Gole Photos.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Switch(checked = vm.backupEnabled, onCheckedChange = ::toggle)
                        }
                        if (vm.backupEnabled && status.running) {
                            Spacer(Modifier.height(14.dp))
                            LinearProgressIndicator(
                                progress = { if (status.total > 0) (status.done + status.progress) / status.total else 0f },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            status.current?.let {
                                Spacer(Modifier.height(6.dp))
                                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                            }
                        }
                        pending?.let {
                            Spacer(Modifier.height(12.dp))
                            Text(
                                if (it.count == 0) "Everything in the chosen folders is backed up."
                                else "${it.count} items (${bytes(it.bytes)}) not backed up yet.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (vm.backupEnabled && !status.running) {
                            TextButton(onClick = { Backup.start(context) }, modifier = Modifier.padding(top = 4.dp)) { Text("Back up now") }
                        }
                    }
                }
            }
            if (access == MediaAccess.Partial) {
                item {
                    Notice("Gole Photos can only see the photos you picked. Allow all photos to back up everything.") {
                        context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
                    }
                }
            }
            item {
                Spacer(Modifier.height(16.dp))
                Row(
                    Modifier.fillMaxWidth().clickable { vm.setBackupWifiOnly(!vm.wifiOnly) }.padding(vertical = 12.dp, horizontal = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Symbols.Wifi, null)
                    Spacer(Modifier.width(16.dp))
                    Column(Modifier.weight(1f)) {
                        Text("Use mobile data", style = MaterialTheme.typography.bodyLarge)
                        Text(
                            if (vm.wifiOnly) "Off. Backs up on Wi-Fi only." else "On. Backs up on any connection.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(checked = !vm.wifiOnly, onCheckedChange = { vm.setBackupWifiOnly(!it) })
                }
            }
            item {
                Spacer(Modifier.height(16.dp))
                Text("Folders to back up", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Camera is on by default. Turn on others, like WhatsApp or Screenshots, to back them up too.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(8.dp))
                if (access == MediaAccess.None) {
                    TextButton(onClick = { permission.launch(DeviceMedia.permissions) }) { Text("Allow access to photos and videos") }
                }
            }
            items(folders.orEmpty(), key = { it.id }) { folder ->
                val on = chosen?.contains(folder.id) == true
                Row(
                    Modifier.fillMaxWidth().clickable {
                        val next = (chosen ?: emptySet()).let { if (on) it - folder.id else it + folder.id }
                        chosen = next
                        vm.setBackupFolders(next)
                    }.padding(vertical = 6.dp, horizontal = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Symbols.Folder, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.width(16.dp))
                    Column(Modifier.weight(1f)) {
                        Text(folder.name, style = MaterialTheme.typography.bodyLarge)
                        Text(
                            "${folder.count} items · ${bytes(folder.bytes)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Checkbox(checked = on, onCheckedChange = null)
                }
            }
            item {
                Spacer(Modifier.height(16.dp))
                Text(
                    "New photos back up in the background when the phone has a connection${if (vm.wifiOnly) " on Wi-Fi" else ""}. Files already in your library (same name and size) are skipped, and everything is encrypted on the phone first.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 32.dp),
                )
            }
        }
    }
}

@Composable
private fun Notice(text: String, onClick: () -> Unit) {
    Card(
        modifier = Modifier.padding(top = 12.dp).fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
    ) {
        Text(text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(16.dp), color = MaterialTheme.colorScheme.onSecondaryContainer)
    }
}
