package com.manishtamang.golephotos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.Route
import com.manishtamang.golephotos.StorageSummary

private val videoColor = Color(0xFFF29900)
private val binColor = Color(0xFF9AA0A6)

fun storageLine(storage: StorageSummary): String = "${bytes(storage.total)} of ${bytes(StorageSummary.QUOTA)} used"

@Composable
fun StorageBar(storage: StorageSummary, height: Int = 8) {
    val quota = StorageSummary.QUOTA.toFloat()
    val photos = storage.photos / quota
    val videos = (storage.videos / quota)
    val bin = (storage.bin / quota)
    val minimum = 0.004f
    Row(
        Modifier.fillMaxWidth().height(height.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant),
    ) {
        listOf(photos to MaterialTheme.colorScheme.primary, videos to videoColor, bin to binColor).forEach { (share, color) ->
            if (share > 0f) Box(Modifier.fillMaxHeight().weight(share.coerceAtLeast(minimum)).background(color))
        }
        val used = listOf(photos, videos, bin).filter { it > 0f }.sumOf { it.coerceAtLeast(minimum).toDouble() }.toFloat()
        if (used < 1f) Spacer(Modifier.weight(1f - used))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StorageScreen(vm: GoleViewModel) {
    val storage = remember(vm.photos) { vm.storage() }
    val screenshots = remember(vm.photos) { vm.listFor(Route.Screenshots) }
    val videos = remember(vm.photos) { vm.listFor(Route.Videos) }
    val largest = remember(vm.photos) { vm.listFor(Route.BySize(true)).take(1).firstOrNull() }
    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { IconButton(onClick = { vm.back() }) { Icon(Symbols.ArrowBack, "Back") } },
                title = { Text("Manage storage") },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
            ) {
                Column(Modifier.padding(20.dp)) {
                    Text(bytes(storage.total), style = MaterialTheme.typography.headlineMedium)
                    Text(
                        "of ${bytes(StorageSummary.QUOTA)} on Sanity's free plan · ${percent(storage.total)} used",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(16.dp))
                    StorageBar(storage, height = 12)
                    Spacer(Modifier.height(14.dp))
                    Legend(MaterialTheme.colorScheme.primary, "Photos", storage.photos)
                    Legend(videoColor, "Videos", storage.videos)
                    Legend(binColor, "Bin", storage.bin)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "${bytes(StorageSummary.QUOTA - storage.total)} left. Sizes are the original files; thumbnails add a little more.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            Text("Review and free up space", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp))
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
            ) {
                StorageRow(Symbols.Download, "Large photos and videos", largest?.let { "Biggest is ${bytes(it.meta.size)}" } ?: "Largest first") {
                    vm.open(Route.BySize(true))
                }
                Divider()
                StorageRow(Symbols.Image, "Small photos and videos", "Smallest first") { vm.open(Route.BySize(false)) }
                Divider()
                StorageRow(Symbols.Movie, "Videos", "${videos.size} · ${bytes(videos.sumOf { it.meta.size })}") { vm.open(Route.Videos) }
                Divider()
                StorageRow(Symbols.Image, "Screenshots", "${screenshots.size} · ${bytes(screenshots.sumOf { it.meta.size })}") {
                    vm.open(Route.Screenshots)
                }
            }
            Card(
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                modifier = Modifier.padding(bottom = 24.dp),
            ) {
                StorageRow(Symbols.Delete, "Bin", "${storage.binCount} items · ${bytes(storage.bin)}") { vm.open(Route.Bin) }
                Divider()
                StorageRow(Symbols.Archive, "Archive", "${storage.archiveCount} items") { vm.open(Route.Archive) }
                Divider()
                StorageRow(Symbols.History, "Recently added", "Newest uploads first") { vm.open(Route.Recent) }
            }
        }
    }
}

private fun percent(used: Long): String {
    val value = used * 100.0 / StorageSummary.QUOTA
    return if (value < 1) "%.1f%%".format(value) else "%.0f%%".format(value)
}

@Composable
private fun Divider() = HorizontalDivider(color = MaterialTheme.colorScheme.surface)

@Composable
private fun Legend(color: Color, label: String, size: Long) {
    Row(Modifier.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(10.dp))
        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Text(bytes(size), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun StorageRow(icon: ImageVector, title: String, subtitle: String, onClick: () -> Unit) = SheetRow(icon, title, subtitle, onClick)
