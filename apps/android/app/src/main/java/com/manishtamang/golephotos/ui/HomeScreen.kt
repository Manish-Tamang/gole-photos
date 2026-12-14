package com.manishtamang.golephotos.ui

import android.app.Activity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.R
import com.manishtamang.golephotos.Route
import com.manishtamang.golephotos.Tab
import com.manishtamang.golephotos.Viewing
import com.manishtamang.golephotos.backup.Backup
import com.manishtamang.golephotos.backup.BackupStatus
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault

@Composable
fun rememberThumbnail(photo: Photo, vault: Vault): ImageBitmap? {
    val bitmap by produceState(vault.cachedThumbnail(photo)?.asImageBitmap(), photo.id) {
        if (value == null) value = runCatching { vault.thumbnail(photo)?.asImageBitmap() }.getOrNull()
    }
    return bitmap
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(vm: GoleViewModel) {
    val vault = vm.vault ?: return
    var selected by remember { mutableStateOf(setOf<String>()) }
    var account by remember { mutableStateOf(false) }
    val backup by Backup.status.collectAsState()
    val library = remember(vm.photos) { vm.listFor(Route.Home) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { uris ->
        if (uris.isNotEmpty()) vm.upload(uris)
    }
    androidx.activity.compose.BackHandler(enabled = selected.isNotEmpty()) { selected = emptySet() }

    Scaffold(
        topBar = {
            if (selected.isNotEmpty()) {
                SelectionBar(vm, Route.Home, library.filter { it.id in selected }, onDone = { selected = emptySet() })
            } else {
                TopAppBar(
                    title = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Image(painterResource(R.drawable.ic_logo), null, Modifier.size(28.dp))
                            Spacer(Modifier.width(10.dp))
                            Text("Gole", fontWeight = FontWeight.SemiBold, fontSize = 21.sp)
                            Text(" Photos", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 21.sp)
                        }
                    },
                    actions = {
                        IconButton(onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)) }) {
                            Icon(Symbols.Add, contentDescription = "Upload")
                        }
                        IconButton(onClick = { vm.open(Route.Backup) }) {
                            Icon(backupIcon(vm.backupEnabled, backup), contentDescription = "Backup")
                        }
                        IconButton(onClick = { account = true }) {
                            Avatar(vm.email, vm.avatar)
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
                )
            }
        },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                TabItem(vm, Tab.Photos, "Photos", Symbols.Image, Symbols.ImageFill)
                TabItem(vm, Tab.Collections, "Collections", Symbols.PhotoLibrary, Symbols.PhotoLibraryFill)
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (vm.tab) {
                Tab.Photos -> PullToRefreshBox(
                    isRefreshing = vm.refreshing,
                    onRefresh = vm::refresh,
                    modifier = Modifier.fillMaxSize(),
                ) {
                    if (library.isEmpty() && !vm.refreshing) {
                        EmptyState("Ready for your photos and videos", "Turn on backup or tap + to add photos. Everything is encrypted before it leaves the phone.")
                    } else {
                        PhotoGrid(
                            photos = library,
                            vault = vault,
                            grouping = Grouping.Captured,
                            selected = selected,
                            onSelected = { selected = it },
                            onOpen = { vm.viewing = Viewing(Route.Home, it.id) },
                        )
                    }
                }
                Tab.Collections -> CollectionsTab(vm, vault)
            }
            Column(Modifier.align(Alignment.BottomCenter)) {
                if (backup.running) BackupChip(backup) { vm.open(Route.Backup) }
                UploadPanel(vm)
            }
        }
    }

    if (account) AccountSheet(vm, onDismiss = { account = false })
}

fun backupIcon(enabled: Boolean, status: BackupStatus): ImageVector = when {
    !enabled -> Symbols.CloudOff
    status.running -> Symbols.CloudUpload
    else -> Symbols.CloudDone
}

@Composable
fun Avatar(email: String?, image: ImageBitmap?, size: Int = 30) {
    if (image != null) {
        Image(
            image,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.size(size.dp).clip(CircleShape),
        )
        return
    }
    Box(
        Modifier.size(size.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            email?.firstOrNull()?.uppercase() ?: "G",
            color = MaterialTheme.colorScheme.onPrimary,
            fontSize = (size * 0.45f).sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.TabItem(
    vm: GoleViewModel,
    tab: Tab,
    label: String,
    icon: ImageVector,
    selectedIcon: ImageVector,
) {
    val selected = vm.tab == tab
    NavigationBarItem(
        selected = selected,
        onClick = { vm.tab = tab },
        icon = { Icon(if (selected) selectedIcon else icon, contentDescription = null) },
        label = { Text(label) },
    )
}

@Composable
fun EmptyState(title: String, body: String) {
    Column(
        Modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(8.dp))
        Text(body, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun BackupChip(status: BackupStatus, onClick: () -> Unit) {
    Card(
        modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
    ) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Symbols.CloudUpload, null, tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(backupLine(status), style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
                LinearProgressIndicator(
                    progress = { if (status.total > 0) (status.done + status.progress) / status.total else 0f },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

fun backupLine(status: BackupStatus): String = when {
    status.running && status.total > 0 -> "Backing up · ${status.total - status.done} left"
    status.running -> status.current ?: "Backing up"
    status.waiting != null -> status.waiting
    status.failed > 0 -> "Backup done · ${status.failed} couldn't be backed up"
    status.finishedAt > 0 -> "Backup complete"
    else -> "Backup is on"
}

@Composable
private fun UploadPanel(vm: GoleViewModel) {
    val tasks = vm.uploads
    if (tasks.isEmpty()) return
    val active = tasks.count { !it.done && it.error == null }
    val failed = tasks.filter { it.error != null }
    val progress = tasks.map { if (it.error != null) 1f else it.progress }.average().toFloat()
    Card(
        modifier = Modifier.padding(16.dp).fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        elevation = CardDefaults.cardElevation(defaultElevation = 6.dp),
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    when {
                        active > 0 -> "Uploading ${tasks.size - active + 1} of ${tasks.size}"
                        failed.isNotEmpty() -> "${failed.size} upload${if (failed.size == 1) "" else "s"} failed"
                        else -> "Upload complete"
                    },
                    style = MaterialTheme.typography.titleSmall,
                    modifier = Modifier.weight(1f),
                )
                if (active == 0 && failed.isNotEmpty()) {
                    TextButton(onClick = vm::dismissFailedUploads) { Text("Dismiss") }
                }
            }
            if (active > 0) {
                Spacer(Modifier.height(10.dp))
                LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
            }
            failed.take(3).forEach {
                Spacer(Modifier.height(6.dp))
                Text("${it.name}: ${it.error}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error, maxLines = 2)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AccountSheet(vm: GoleViewModel, onDismiss: () -> Unit) {
    val activity = LocalContext.current as Activity
    val backup by Backup.status.collectAsState()
    val storage = remember(vm.photos) { vm.storage() }
    fun go(route: Route) {
        onDismiss()
        vm.open(route)
    }
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = MaterialTheme.colorScheme.surfaceContainer) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(bottom = 12.dp)) {
            Row(Modifier.padding(horizontal = 24.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(vm.email, vm.avatar, 44)
                Spacer(Modifier.width(14.dp))
                Column {
                    Text("Signed in", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(vm.email ?: "Gole Photos", style = MaterialTheme.typography.titleMedium)
                }
            }
            Spacer(Modifier.height(12.dp))
            Card(
                modifier = Modifier.padding(horizontal = 16.dp).fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            ) {
                SheetRow(backupIcon(vm.backupEnabled, backup), "Backup", if (vm.backupEnabled) backupLine(backup) else "Off") { go(Route.Backup) }
                HorizontalDivider(color = MaterialTheme.colorScheme.surfaceContainer)
                Column(Modifier.clickable { go(Route.Storage) }.padding(horizontal = 20.dp, vertical = 16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Symbols.Cloud, null)
                        Spacer(Modifier.width(16.dp))
                        Text("Storage", style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                        Icon(Symbols.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(Modifier.height(10.dp))
                    StorageBar(storage)
                    Spacer(Modifier.height(6.dp))
                    Text(storageLine(storage), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Spacer(Modifier.height(8.dp))
            SheetRow(Symbols.Archive, "Archive", null) { go(Route.Archive) }
            SheetRow(Symbols.Delete, "Bin", null) { go(Route.Bin) }
            SheetRow(Symbols.Logout, "Sign out", null) {
                onDismiss()
                vm.signOut(activity)
            }
        }
    }
}

@Composable
fun SheetRow(icon: ImageVector, title: String, subtitle: String?, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            subtitle?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }
}
