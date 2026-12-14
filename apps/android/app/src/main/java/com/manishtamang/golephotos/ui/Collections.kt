package com.manishtamang.golephotos.ui

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.manishtamang.golephotos.AlbumSummary
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.Route
import com.manishtamang.golephotos.Viewing
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault

@Composable
fun CollectionsTab(vm: GoleViewModel, vault: Vault) {
    val albums = remember(vm.photos) { vm.albums() }
    val storage = remember(vm.photos) { vm.storage() }
    var naming by remember { mutableStateOf(false) }
    val shortcuts = listOf(
        Triple(Symbols.Star, "Favorites", Route.Favorites),
        Triple(Symbols.Movie, "Videos", Route.Videos),
        Triple(Symbols.History, "Recently added", Route.Recent),
        Triple(Symbols.Image, "Screenshots", Route.Screenshots),
        Triple(Symbols.Archive, "Archive", Route.Archive),
        Triple(Symbols.Delete, "Bin", Route.Bin),
    )
    LazyVerticalGrid(
        columns = GridCells.Fixed(2),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 112.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        items(shortcuts, key = { it.second }) { (icon, label, route) ->
            Shortcut(icon, label) { vm.open(route) }
        }
        item(span = { GridItemSpan(maxLineSpan) }, key = "storage") {
            Column(
                Modifier
                    .clip(RoundedCornerShape(20.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainer)
                    .clickable { vm.open(Route.Storage) }
                    .padding(16.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Symbols.Cloud, null)
                    Spacer(Modifier.width(12.dp))
                    Text(storageLine(storage), style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                    Icon(Symbols.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(10.dp))
                StorageBar(storage)
            }
        }
        item(span = { GridItemSpan(maxLineSpan) }, key = "albums") {
            Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Albums", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                TextButton(onClick = { naming = true }) {
                    Icon(Symbols.Add, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("New album")
                }
            }
        }
        if (albums.isEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }, key = "no-albums") {
                Text(
                    "Make an album, or select photos and tap Add to album.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        items(albums, key = { "album:${it.name}" }) { album ->
            AlbumCard(album, vault) { vm.open(Route.Album(album.name)) }
        }
    }
    if (naming) {
        AlbumNameDialog(
            title = "New album",
            initial = "",
            taken = albums.map { it.name }.toSet(),
            onDismiss = { naming = false },
            onDone = { name ->
                naming = false
                vm.open(Route.AddTo(name))
            },
        )
    }
}

@Composable
private fun Shortcut(icon: ImageVector, label: String, onClick: () -> Unit) {
    Row(
        Modifier
            .clip(RoundedCornerShape(20.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer)
            .clickable(onClick = onClick)
            .heightIn(min = 56.dp)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, tint = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.width(12.dp))
        Text(label, style = MaterialTheme.typography.titleSmall)
    }
}

@Composable
private fun AlbumCard(album: AlbumSummary, vault: Vault, onClick: () -> Unit) {
    val cover = rememberThumbnail(album.cover, vault)
    Column(Modifier.clickable(onClick = onClick)) {
        Box(
            Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(16.dp)).background(MaterialTheme.colorScheme.surfaceVariant),
        ) {
            cover?.let { Image(it, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
        }
        Spacer(Modifier.height(8.dp))
        Text(album.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            if (album.count == 1) "1 item" else "${album.count} items",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
fun AlbumNameDialog(title: String, initial: String, taken: Set<String>, onDismiss: () -> Unit, onDone: (String) -> Unit) {
    var name by remember { mutableStateOf(initial) }
    val trimmed = name.trim()
    val clash = trimmed != initial && trimmed in taken
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it.take(80) },
                singleLine = true,
                label = { Text("Album name") },
                isError = clash,
                supportingText = if (clash) ({ Text("You already have an album with this name") }) else null,
            )
        },
        confirmButton = {
            TextButton(enabled = trimmed.isNotEmpty() && !clash, onClick = { onDone(trimmed) }) { Text("Done") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun AlbumPickerDialog(albums: List<AlbumSummary>, vault: Vault, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    var naming by remember { mutableStateOf(false) }
    if (naming) {
        AlbumNameDialog("New album", "", albums.map { it.name }.toSet(), onDismiss = { naming = false }, onDone = onPick)
        return
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add to album") },
        text = {
            LazyColumn(Modifier.heightIn(max = 420.dp)) {
                item {
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { naming = true }.padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.secondaryContainer),
                            contentAlignment = Alignment.Center,
                        ) { Icon(Symbols.Add, null, tint = MaterialTheme.colorScheme.onSecondaryContainer) }
                        Spacer(Modifier.width(14.dp))
                        Text("New album", style = MaterialTheme.typography.titleSmall)
                    }
                }
                items(albums, key = { it.name }) { album ->
                    val cover = rememberThumbnail(album.cover, vault)
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { onPick(album.name) }.padding(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                            cover?.let { Image(it, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
                        }
                        Spacer(Modifier.width(14.dp))
                        Column {
                            Text(album.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${album.count} items", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SelectionBar(vm: GoleViewModel, route: Route, targets: List<Photo>, onDone: () -> Unit) {
    val vault = vm.vault ?: return
    var picking by remember { mutableStateOf(false) }
    var confirmForever by remember { mutableStateOf(false) }
    var confirmBin by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    fun finish(action: () -> Unit) {
        action()
        onDone()
    }
    TopAppBar(
        navigationIcon = { IconButton(onClick = onDone) { Icon(Symbols.Close, "Clear selection") } },
        title = { Text("${targets.size}") },
        actions = {
            if (route == Route.Bin) {
                IconButton(onClick = { finish { vm.restore(targets) } }) { Icon(Symbols.RestoreFromTrash, "Restore") }
                IconButton(onClick = { confirmForever = true }) { Icon(Symbols.DeleteForever, "Delete forever") }
            } else {
                val allFavorite = targets.isNotEmpty() && targets.all { it.favorite }
                IconButton(onClick = { finish { vm.setFavorite(targets, !allFavorite) } }) {
                    Icon(if (allFavorite) Symbols.StarFill else Symbols.Star, if (allFavorite) "Remove favorite" else "Favorite")
                }
                IconButton(onClick = { picking = true }) { Icon(Symbols.PhotoAlbum, "Add to album") }
                IconButton(onClick = { confirmBin = true }) { Icon(Symbols.Delete, "Move to bin") }
                Box {
                    IconButton(onClick = { menu = true }) { Icon(Symbols.MoreVert, "More") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        val archived = targets.isNotEmpty() && targets.all { it.flags.archived }
                        DropdownMenuItem(
                            text = { Text(if (archived) "Unarchive" else "Archive") },
                            leadingIcon = { Icon(if (archived) Symbols.Unarchive else Symbols.Archive, null) },
                            onClick = {
                                menu = false
                                finish { vm.setArchived(targets, !archived) }
                            },
                        )
                        if (route is Route.Album) {
                            DropdownMenuItem(
                                text = { Text("Remove from album") },
                                leadingIcon = { Icon(Symbols.Close, null) },
                                onClick = {
                                    menu = false
                                    finish { vm.removeFromAlbum(targets, route.name) }
                                },
                            )
                        }
                    }
                }
            }
        },
        colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    )
    if (picking) {
        AlbumPickerDialog(
            albums = remember(vm.photos) { vm.albums() },
            vault = vault,
            onDismiss = { picking = false },
            onPick = { name ->
                picking = false
                finish { vm.addToAlbum(targets, name) }
            },
        )
    }
    if (confirmBin) {
        MoveToBinDialog(
            count = targets.size,
            video = targets.singleOrNull()?.isVideo == true,
            onDismiss = { confirmBin = false },
            onConfirm = {
                confirmBin = false
                finish { vm.moveToBin(targets) }
            },
        )
    }
    if (confirmForever) {
        AlertDialog(
            onDismissRequest = { confirmForever = false },
            title = { Text("Delete ${if (targets.size == 1) "this item" else "${targets.size} items"} forever?") },
            text = { Text("They'll be removed from your library and from Sanity. This can't be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmForever = false
                    finish { vm.deleteForever(targets) }
                }) { Text("Delete forever") }
            },
            dismissButton = { TextButton(onClick = { confirmForever = false }) { Text("Cancel") } },
        )
    }
}

@Composable
fun MoveToBinDialog(count: Int, onDismiss: () -> Unit, onConfirm: () -> Unit, video: Boolean = false) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Symbols.Delete, null) },
        title = {
            Text(
                when {
                    count > 1 -> "Move $count items to the bin?"
                    video -> "Move this video to the bin?"
                    else -> "Move this photo to the bin?"
                },
            )
        },
        text = { Text("${if (count > 1) "They" else "It"} will stay in the bin until you restore ${if (count > 1) "them" else "it"} or delete ${if (count > 1) "them" else "it"} forever.") },
        confirmButton = { TextButton(onClick = onConfirm) { Text("Move to bin") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

private fun titleOf(route: Route): String = when (route) {
    Route.Favorites -> "Favorites"
    Route.Videos -> "Videos"
    Route.Recent -> "Recently added"
    Route.Archive -> "Archive"
    Route.Bin -> "Bin"
    Route.Screenshots -> "Screenshots"
    is Route.Album -> route.name
    is Route.BySize -> if (route.largest) "Largest first" else "Smallest first"
    else -> ""
}

private fun emptyText(route: Route): Pair<String, String> = when (route) {
    Route.Favorites -> "No favorites yet" to "Tap the star on a photo to find it here."
    Route.Videos -> "No videos yet" to "Videos you back up show up here."
    Route.Archive -> "Nothing archived" to "Archive photos to hide them from Photos without deleting them."
    Route.Bin -> "Bin is empty" to "Items you move to the bin stay here until you delete them forever."
    Route.Screenshots -> "No screenshots" to "Screenshots you back up show up here."
    is Route.Album -> "This album is empty" to "Select photos and tap Add to album."
    else -> "Nothing here yet" to ""
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CollectionScreen(vm: GoleViewModel, route: Route) {
    val vault = vm.vault ?: return
    val photos = remember(vm.photos, route) { vm.listFor(route) }
    var selected by remember(route) { mutableStateOf(setOf<String>()) }
    var menu by remember { mutableStateOf(false) }
    var renaming by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf<String?>(null) }
    BackHandler(enabled = selected.isNotEmpty()) { selected = emptySet() }

    Scaffold(
        topBar = {
            if (selected.isNotEmpty()) {
                SelectionBar(vm, route, photos.filter { it.id in selected }, onDone = { selected = emptySet() })
            } else {
                TopAppBar(
                    navigationIcon = { IconButton(onClick = { vm.back() }) { Icon(Symbols.ArrowBack, "Back") } },
                    title = {
                        Column {
                            Text(titleOf(route), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (photos.isNotEmpty()) {
                                Text(
                                    if (photos.size == 1) "1 item" else "${photos.size} items",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    },
                    actions = {
                        when (route) {
                            Route.Bin -> if (photos.isNotEmpty()) TextButton(onClick = { confirm = "bin" }) { Text("Empty bin") }
                            is Route.Album -> {
                                IconButton(onClick = { vm.open(Route.AddTo(route.name)) }) { Icon(Symbols.Add, "Add photos") }
                                Box {
                                IconButton(onClick = { menu = true }) { Icon(Symbols.MoreVert, "More") }
                                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                    DropdownMenuItem(text = { Text("Rename album") }, leadingIcon = { Icon(Symbols.Edit, null) }, onClick = {
                                        menu = false
                                        renaming = true
                                    })
                                    DropdownMenuItem(text = { Text("Delete album") }, leadingIcon = { Icon(Symbols.Delete, null) }, onClick = {
                                        menu = false
                                        confirm = "album"
                                    })
                                }
                                }
                            }
                            is Route.BySize -> TextButton(onClick = {
                                vm.back()
                                vm.open(Route.BySize(!route.largest))
                            }) { Text(if (route.largest) "Smallest first" else "Largest first") }
                            else -> Unit
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
                )
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            if (photos.isEmpty()) {
                val (title, body) = emptyText(route)
                EmptyState(title, body)
            } else {
                PhotoGrid(
                    photos = photos,
                    vault = vault,
                    grouping = when (route) {
                        Route.Recent -> Grouping.Uploaded
                        Route.Bin, is Route.BySize -> Grouping.None
                        else -> Grouping.Captured
                    },
                    selected = selected,
                    onSelected = { selected = it },
                    onOpen = { vm.viewing = Viewing(route, it.id) },
                    badge = when (route) {
                        is Route.BySize -> ({ photo: Photo -> bytes(photo.meta.size) })
                        Route.Bin -> ({ photo: Photo -> photo.flags.trashedAt?.let { "Binned ${dayLabel(dayOf(it))}" } })
                        else -> null
                    },
                )
            }
        }
    }

    if (renaming && route is Route.Album) {
        AlbumNameDialog(
            title = "Rename album",
            initial = route.name,
            taken = remember(vm.photos) { vm.albums().map { it.name }.toSet() },
            onDismiss = { renaming = false },
            onDone = {
                renaming = false
                vm.renameAlbum(route.name, it)
            },
        )
    }
    confirm?.let { kind ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(if (kind == "bin") "Empty the bin?" else "Delete this album?") },
            text = {
                Text(
                    if (kind == "bin") "${photos.size} items will be deleted forever from your library and Sanity. This can't be undone."
                    else "The album is removed. Its photos and videos stay in your library.",
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirm = null
                    if (kind == "bin") vm.deleteForever(photos) else if (route is Route.Album) vm.deleteAlbum(route.name)
                }) { Text(if (kind == "bin") "Empty bin" else "Delete") }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddToAlbumScreen(vm: GoleViewModel, album: String) {
    val vault = vm.vault ?: return
    val photos = remember(vm.photos, album) { vm.listFor(Route.AddTo(album)) }
    var selected by remember(album) { mutableStateOf(setOf<String>()) }
    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = { IconButton(onClick = { vm.back() }) { Icon(Symbols.Close, "Cancel") } },
                title = {
                    Column {
                        Text("Add to $album", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            if (selected.isEmpty()) "Select photos" else "${selected.size} selected",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                actions = {
                    Button(
                        enabled = selected.isNotEmpty(),
                        onClick = {
                            vm.addToAlbum(photos.filter { it.id in selected }, album)
                            vm.back()
                            if (vm.route != Route.Album(album)) vm.open(Route.Album(album))
                        },
                        modifier = Modifier.padding(end = 8.dp),
                    ) { Text("Add") }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
            )
        },
    ) { padding ->
        PhotoGrid(
            photos = photos,
            vault = vault,
            grouping = Grouping.Captured,
            selected = selected.ifEmpty { setOf("\u0000") },
            onSelected = { selected = it - "\u0000" },
            onOpen = { selected = if (it.id in selected) selected - it.id else selected + it.id },
            modifier = Modifier.padding(padding),
        )
    }
}
