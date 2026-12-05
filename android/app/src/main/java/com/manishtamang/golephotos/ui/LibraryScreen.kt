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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.R
import com.manishtamang.golephotos.Tab
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault

private sealed interface Entry {
    val key: String

    data class Header(val label: String) : Entry {
        override val key = "h:$label"
    }

    data class Tile(val photo: Photo, val index: Int) : Entry {
        override val key = photo.id
    }
}

private fun entries(photos: List<Photo>): List<Entry> {
    val out = mutableListOf<Entry>()
    var current: String? = null
    photos.forEachIndexed { index, photo ->
        val label = dayLabel(dayOf(photo.capturedAt))
        if (label != current) {
            out += Entry.Header(label)
            current = label
        }
        out += Entry.Tile(photo, index)
    }
    return out
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryScreen(vm: GoleViewModel, onOpen: (List<String>, Int) -> Unit) {
    val activity = LocalContext.current as Activity
    val vault = vm.vault ?: return
    val visible = vm.visible
    val grid = remember(visible) { entries(visible) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { uris ->
        if (uris.isNotEmpty()) vm.upload(uris)
    }

    Scaffold(
        topBar = {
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
                    IconButton(onClick = { vm.signOut(activity) }) {
                        Icon(Symbols.Logout, contentDescription = "Sign out")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                TabItem(vm, Tab.Photos, "Photos", Symbols.Image, Symbols.ImageFill)
                TabItem(vm, Tab.Favorites, "Favorites", Symbols.Star, Symbols.StarFill)
                TabItem(vm, Tab.Videos, "Videos", Symbols.PlayCircle, Symbols.PlayCircleFill)
            }
        },
    ) { padding ->
        PullToRefreshBox(
            isRefreshing = vm.refreshing,
            onRefresh = vm::refresh,
            modifier = Modifier.fillMaxSize().padding(padding),
        ) {
            if (visible.isEmpty() && !vm.refreshing) {
                EmptyState(vm.tab)
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(92.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                    contentPadding = PaddingValues(bottom = 96.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    items(grid, key = { it.key }, span = { if (it is Entry.Header) GridItemSpan(maxLineSpan) else GridItemSpan(1) }) { entry ->
                        when (entry) {
                            is Entry.Header -> Text(
                                entry.label,
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.padding(start = 16.dp, top = 20.dp, bottom = 10.dp),
                            )
                            is Entry.Tile -> PhotoTile(entry.photo, vault) {
                                onOpen(visible.map { it.id }, entry.index)
                            }
                        }
                    }
                }
            }
            UploadPanel(vm, Modifier.align(Alignment.BottomCenter))
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.TabItem(
    vm: GoleViewModel,
    tab: Tab,
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    selectedIcon: androidx.compose.ui.graphics.vector.ImageVector,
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
private fun EmptyState(tab: Tab) {
    val (title, body) = when (tab) {
        Tab.Photos -> "Ready for your photos and videos" to "Tap + to back up from this phone. Everything is encrypted before it leaves the device."
        Tab.Favorites -> "No favorites yet" to "Star photos and videos in the viewer to find them here."
        Tab.Videos -> "No videos yet" to "Videos you back up show up here."
    }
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
fun rememberThumbnail(photo: Photo, vault: Vault): ImageBitmap? {
    val bitmap by produceState(vault.cachedThumbnail(photo)?.asImageBitmap(), photo.id) {
        if (value == null) value = runCatching { vault.thumbnail(photo)?.asImageBitmap() }.getOrNull()
    }
    return bitmap
}

private val badgeShadow = Shadow(Color(0x99000000), blurRadius = 6f)

@Composable
private fun PhotoTile(photo: Photo, vault: Vault, onClick: () -> Unit) {
    val bitmap = rememberThumbnail(photo, vault)
    Box(
        Modifier
            .aspectRatio(1f)
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .clickable(onClick = onClick),
    ) {
        if (bitmap != null) {
            Image(bitmap, contentDescription = photo.meta.name, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
        if (photo.isVideo) {
            Row(
                Modifier.align(Alignment.TopEnd).padding(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    duration(photo.meta.duration),
                    color = Color.White,
                    style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium, shadow = badgeShadow),
                )
                Spacer(Modifier.width(3.dp))
                Icon(Symbols.PlayCircleFill, null, tint = Color.White, modifier = Modifier.size(16.dp))
            }
        }
        if (photo.favorite) {
            Icon(Symbols.StarFill, null, tint = Color.White, modifier = Modifier.align(Alignment.BottomStart).padding(6.dp).size(16.dp))
        }
    }
}

@Composable
private fun UploadPanel(vm: GoleViewModel, modifier: Modifier) {
    val tasks = vm.uploads
    if (tasks.isEmpty()) return
    val active = tasks.count { !it.done && it.error == null }
    val failed = tasks.filter { it.error != null }
    val progress = tasks.map { if (it.error != null) 1f else it.progress }.average().toFloat()
    Card(
        modifier = modifier.padding(16.dp).fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        elevation = CardDefaults.cardElevation(defaultElevation = 6.dp),
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    when {
                        active > 0 -> "Backing up ${tasks.size - active + 1} of ${tasks.size}"
                        failed.isNotEmpty() -> "${failed.size} upload${if (failed.size == 1) "" else "s"} failed"
                        else -> "Backup complete"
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
