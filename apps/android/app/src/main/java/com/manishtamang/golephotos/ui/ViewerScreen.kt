package com.manishtamang.golephotos.ui

import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.view.Surface
import android.view.TextureView
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.Route
import com.manishtamang.golephotos.data.Dates
import com.manishtamang.golephotos.data.EncryptedMediaSource
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ViewerScreen(photos: List<Photo>, startId: String, route: Route, vault: Vault, vm: GoleViewModel, onClose: () -> Unit) {
    BackHandler(onBack = onClose)
    val start = remember { photos.indexOfFirst { it.id == startId }.coerceAtLeast(0) }
    val pager = rememberPagerState(initialPage = start) { photos.size }
    val current = photos.getOrNull(pager.currentPage.coerceAtMost(photos.lastIndex))
    var chrome by remember { mutableStateOf(true) }
    var confirmForever by remember { mutableStateOf<Photo?>(null) }
    var confirmBin by remember { mutableStateOf<Photo?>(null) }
    var info by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var picking by remember { mutableStateOf(false) }
    var shown by remember { mutableStateOf(false) }
    val alpha by animateFloatAsState(if (shown) 1f else 0f, tween(160), label = "viewer")
    val topScrim = Brush.verticalGradient(listOf(Color(0x99000000), Color.Transparent))
    val bottomScrim = Brush.verticalGradient(listOf(Color.Transparent, Color(0x99000000)))
    val inBin = route == Route.Bin

    LaunchedEffect(Unit) { shown = true }
    DisposableEffect(Unit) {
        onDispose { vault.clearPlainFiles() }
    }

    Box(Modifier.fillMaxSize().graphicsLayer { this.alpha = alpha }.background(Color.Black)) {
        HorizontalPager(
            pager,
            key = { photos[it].id },
            beyondViewportPageCount = 1,
            modifier = Modifier.fillMaxSize(),
        ) { page ->
            val photo = photos[page]
            val active = page == pager.currentPage
            if (photo.isVideo) {
                VideoPage(photo, vault, active, chrome, onTap = { chrome = !chrome })
            } else {
                ImagePage(photo, vault, onTap = { chrome = !chrome }, onSwipeUp = { info = true })
            }
        }

        AnimatedVisibility(chrome, enter = fadeIn(tween(150)), exit = fadeOut(tween(150))) {
            Row(
                Modifier.fillMaxWidth().background(topScrim).safeDrawingPadding().padding(4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onClose) { Icon(Symbols.ArrowBack, "Back", tint = Color.White) }
                current?.let {
                    Column(Modifier.weight(1f).padding(start = 4.dp)) {
                        Text(longDate(it.capturedAt), color = Color.White, fontSize = 15.sp)
                        Text(clockTime(it.capturedAt), color = Color(0xCCFFFFFF), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                if (!inBin) {
                    Box {
                        IconButton(onClick = { menu = true }) { Icon(Symbols.MoreVert, "More", tint = Color.White) }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                            val photo = current
                            if (photo != null) {
                                DropdownMenuItem(
                                    text = { Text("Add to album") },
                                    leadingIcon = { Icon(Symbols.PhotoAlbum, null) },
                                    onClick = {
                                        menu = false
                                        picking = true
                                    },
                                )
                                DropdownMenuItem(
                                    text = { Text(if (photo.flags.archived) "Unarchive" else "Archive") },
                                    leadingIcon = { Icon(if (photo.flags.archived) Symbols.Unarchive else Symbols.Archive, null) },
                                    onClick = {
                                        menu = false
                                        vm.setArchived(listOf(photo), !photo.flags.archived)
                                    },
                                )
                                if (route is Route.Album) {
                                    DropdownMenuItem(
                                        text = { Text("Remove from album") },
                                        leadingIcon = { Icon(Symbols.Close, null) },
                                        onClick = {
                                            menu = false
                                            vm.removeFromAlbum(listOf(photo), route.name)
                                        },
                                    )
                                }
                                DropdownMenuItem(
                                    text = { Text("Save to device") },
                                    leadingIcon = { Icon(Symbols.Download, null) },
                                    onClick = {
                                        menu = false
                                        vm.save(photo)
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }

        AnimatedVisibility(
            chrome && current != null,
            enter = fadeIn(tween(150)),
            exit = fadeOut(tween(150)),
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            val photo = current ?: return@AnimatedVisibility
            Row(
                Modifier.fillMaxWidth().background(bottomScrim).navigationBarsPadding().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                if (inBin) {
                    BarButton(Symbols.RestoreFromTrash, "Restore") { vm.restore(listOf(photo)) }
                    BarButton(Symbols.Info, "Info") { info = true }
                    BarButton(Symbols.DeleteForever, "Delete") { confirmForever = photo }
                } else {
                    BarButton(if (photo.favorite) Symbols.StarFill else Symbols.Star, if (photo.favorite) "Favorited" else "Favorite") {
                        vm.setFavorite(listOf(photo), !photo.favorite)
                    }
                    BarButton(Symbols.Info, "Info") { info = true }
                    BarButton(Symbols.PhotoAlbum, "Add to") { picking = true }
                    BarButton(Symbols.Delete, "Delete") { confirmBin = photo }
                }
            }
        }
    }

    if (info && current != null) {
        InfoSheet(current, onDismiss = { info = false })
    }
    if (picking && current != null) {
        AlbumPickerDialog(
            albums = remember(vm.photos) { vm.albums() },
            vault = vault,
            onDismiss = { picking = false },
            onPick = { name ->
                picking = false
                vm.addToAlbum(listOf(current), name)
            },
        )
    }
    confirmBin?.let { photo ->
        MoveToBinDialog(
            count = 1,
            video = photo.isVideo,
            onDismiss = { confirmBin = null },
            onConfirm = {
                confirmBin = null
                vm.moveToBin(listOf(photo))
            },
        )
    }
    confirmForever?.let { photo ->
        AlertDialog(
            onDismissRequest = { confirmForever = null },
            title = { Text("Delete this ${if (photo.isVideo) "video" else "photo"} forever?") },
            text = { Text("It will be removed from your library and from Sanity. This can't be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmForever = null
                    vm.deleteForever(listOf(photo))
                }) { Text("Delete forever") }
            },
            dismissButton = { TextButton(onClick = { confirmForever = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun BarButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Column(
        Modifier.clip(RoundedCornerShape(16.dp)).clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icon, label, tint = Color.White)
        Text(label, color = Color.White, fontSize = 11.sp)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InfoSheet(photo: Photo, onDismiss: () -> Unit) {
    val meta = photo.meta
    ModalBottomSheet(onDismissRequest = onDismiss, containerColor = MaterialTheme.colorScheme.surfaceContainer) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 24.dp).padding(bottom = 24.dp)) {
            Text(longDate(photo.capturedAt), style = MaterialTheme.typography.titleLarge)
            Text(
                buildString {
                    append(clockTime(photo.capturedAt))
                    if (meta.takenAt == null) append(" · date from ${if (Dates.fromName(meta.name) != null) "file name" else "file"}")
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(20.dp))
            Text("Details", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(8.dp))
            InfoRow(if (photo.isVideo) Symbols.Movie else Symbols.Image, meta.name, buildList {
                if (meta.width != null && meta.height != null) {
                    add("${meta.width} × ${meta.height}")
                    if (!photo.isVideo) add("%.1f MP".format(meta.width * meta.height / 1_000_000.0))
                }
                meta.duration?.let { add(duration(it)) }
                add(bytes(meta.size))
            }.joinToString(" · "))
            InfoRow(Symbols.Info, "Type", meta.type)
            InfoRow(Symbols.CloudDone, "Backed up", "${longDate(photo.uploadedAt)}, ${clockTime(photo.uploadedAt)} · encrypted")
            if (photo.flags.albums.isNotEmpty()) InfoRow(Symbols.PhotoAlbum, "Albums", photo.flags.albums.joinToString(", "))
            if (photo.flags.archived) InfoRow(Symbols.Archive, "Archived", "Hidden from Photos")
            photo.flags.trashedAt?.let { InfoRow(Symbols.Delete, "In bin", "Since ${longDate(it)}") }
        }
    }
}

@Composable
private fun InfoRow(icon: ImageVector, title: String, subtitle: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.width(16.dp))
        Column {
            Text(title, style = MaterialTheme.typography.bodyLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun rememberScreenEdge(): Int {
    val configuration = LocalConfiguration.current
    val density = LocalDensity.current.density
    return (maxOf(configuration.screenWidthDp, configuration.screenHeightDp) * density).toInt().coerceIn(1080, 3072)
}

@Composable
private fun DelayedSpinner(visible: Boolean, progress: Float? = null, modifier: Modifier = Modifier) {
    var late by remember { mutableStateOf(false) }
    LaunchedEffect(visible) {
        late = false
        if (visible) {
            delay(600)
            late = true
        }
    }
    if (!visible || !late) return
    Box(
        modifier.size(44.dp).clip(CircleShape).background(Color(0x66000000)),
        contentAlignment = Alignment.Center,
    ) {
        if (progress != null && progress > 0f) {
            CircularProgressIndicator(
                progress = { progress },
                modifier = Modifier.size(26.dp),
                color = Color.White,
                trackColor = Color(0x33FFFFFF),
                strokeWidth = 2.5.dp,
            )
        } else {
            CircularProgressIndicator(Modifier.size(26.dp), color = Color.White, strokeWidth = 2.5.dp)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ImagePage(photo: Photo, vault: Vault, onTap: () -> Unit, onSwipeUp: () -> Unit) {
    val thumbnail = rememberThumbnail(photo, vault)
    val maxEdge = rememberScreenEdge()
    val cached = remember(photo.id) { vault.cachedImage(photo)?.asImageBitmap() }
    var full by remember(photo.id) { mutableStateOf(cached) }
    var progress by remember(photo.id) { mutableFloatStateOf(0f) }
    var failed by remember(photo.id) { mutableStateOf<String?>(null) }
    val reveal = remember(photo.id) { Animatable(if (cached != null) 1f else 0f) }

    LaunchedEffect(photo.id) {
        if (full != null) return@LaunchedEffect
        try {
            full = vault.image(photo, maxEdge) { progress = it }?.asImageBitmap()
            if (full == null) failed = "This format can't be shown on this phone. Save it to open it in another app."
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            failed = error.message ?: "Could not open this photo"
        }
    }
    LaunchedEffect(full) {
        if (full != null) reveal.animateTo(1f, tween(220))
    }

    var scale by remember(photo.id) { mutableFloatStateOf(1f) }
    var offset by remember(photo.id) { mutableStateOf(Offset.Zero) }
    val transform = rememberTransformableState { zoom, pan, _ ->
        scale = (scale * zoom).coerceIn(1f, 5f)
        offset = if (scale > 1f) offset + pan else Offset.Zero
    }

    Box(
        Modifier
            .fillMaxSize()
            .pointerInput(photo.id) {
                detectTapGestures(
                    onTap = { onTap() },
                    onDoubleTap = {
                        if (scale > 1f) {
                            scale = 1f
                            offset = Offset.Zero
                        } else {
                            scale = 2.5f
                        }
                    },
                )
            }
            .pointerInput(photo.id) {
                var travel = 0f
                detectVerticalDragGestures(
                    onDragStart = { travel = 0f },
                    onDragEnd = { if (travel < -120f && scale <= 1f) onSwipeUp() },
                    onVerticalDrag = { change, amount ->
                        if (scale <= 1f) {
                            travel += amount
                            change.consume()
                        }
                    },
                )
            }
            .transformable(transform, canPan = { scale > 1f }),
        contentAlignment = Alignment.Center,
    ) {
        val layer = Modifier
            .fillMaxSize()
            .graphicsLayer(scaleX = scale, scaleY = scale, translationX = offset.x, translationY = offset.y)
        if (thumbnail != null && reveal.value < 1f) {
            Image(thumbnail, null, contentScale = ContentScale.Fit, modifier = layer)
        }
        full?.let {
            Image(it, photo.meta.name, contentScale = ContentScale.Fit, modifier = layer.graphicsLayer { alpha = reveal.value })
        }
        failed?.let { Message(it) }
        DelayedSpinner(visible = full == null && failed == null, progress = progress)
    }
}

@Composable
private fun Message(text: String) {
    Text(
        text,
        color = Color.White,
        modifier = Modifier.padding(32.dp).clip(CircleShape).background(Color(0x66000000)).padding(horizontal = 16.dp, vertical = 10.dp),
    )
}

@Composable
private fun VideoPage(photo: Photo, vault: Vault, active: Boolean, chrome: Boolean, onTap: () -> Unit) {
    val thumbnail = rememberThumbnail(photo, vault)
    val isActive by rememberUpdatedState(active)
    var player by remember(photo.id) { mutableStateOf<MediaPlayer?>(null) }
    var surface by remember(photo.id) { mutableStateOf<Surface?>(null) }
    var prepared by remember(photo.id) { mutableStateOf(false) }
    var rendering by remember(photo.id) { mutableStateOf(false) }
    var buffering by remember(photo.id) { mutableStateOf(false) }
    var playing by remember(photo.id) { mutableStateOf(false) }
    var ended by remember(photo.id) { mutableStateOf(false) }
    var dragging by remember(photo.id) { mutableStateOf(false) }
    var position by remember(photo.id) { mutableIntStateOf(0) }
    var length by remember(photo.id) { mutableIntStateOf(((photo.meta.duration ?: 0.0) * 1000).toInt()) }
    var error by remember(photo.id) { mutableStateOf<String?>(null) }

    DisposableEffect(photo.id, active) {
        if (!active) return@DisposableEffect onDispose {}
        error = null
        val source = EncryptedMediaSource(vault, photo)
        val media = MediaPlayer()
        media.setOnPreparedListener {
            prepared = true
            if (it.duration > 0) length = it.duration
            if (isActive) {
                it.start()
                playing = true
            }
        }
        media.setOnInfoListener { _, what, _ ->
            when (what) {
                MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START -> rendering = true
                MediaPlayer.MEDIA_INFO_BUFFERING_START -> buffering = true
                MediaPlayer.MEDIA_INFO_BUFFERING_END -> buffering = false
            }
            false
        }
        media.setOnCompletionListener {
            playing = false
            ended = true
            position = length
        }
        media.setOnErrorListener { _, _, _ ->
            playing = false
            error = "This video can't be played on this phone. Save it to open it in another app."
            true
        }
        try {
            media.setDataSource(source)
            media.prepareAsync()
        } catch (failure: Exception) {
            error = failure.message ?: "Could not open this video"
        }
        player = media
        onDispose {
            player = null
            prepared = false
            rendering = false
            buffering = false
            playing = false
            ended = false
            position = 0
            media.setOnPreparedListener(null)
            media.setOnInfoListener(null)
            media.setOnCompletionListener(null)
            media.setOnErrorListener(null)
            source.close()
            media.release()
        }
    }

    LaunchedEffect(player, surface) {
        runCatching { player?.setSurface(surface) }
    }

    LaunchedEffect(active, prepared) {
        val media = player ?: return@LaunchedEffect
        if (!prepared) return@LaunchedEffect
        if (active && !ended && !media.isPlaying) {
            media.start()
            playing = true
        } else if (!active && media.isPlaying) {
            media.pause()
            playing = false
        }
    }

    LaunchedEffect(playing) {
        while (playing) {
            if (!dragging) position = runCatching { player?.currentPosition ?: 0 }.getOrDefault(position)
            delay(200)
        }
    }

    LaunchedEffect(chrome, playing, active) {
        if (chrome && playing && active) {
            delay(3000)
            onTap()
        }
    }

    fun toggle() {
        val media = player ?: return
        if (!prepared) return
        if (media.isPlaying) {
            media.pause()
            playing = false
        } else {
            if (ended) {
                media.seekTo(0)
                ended = false
                position = 0
            }
            media.start()
            playing = true
        }
    }

    Box(
        Modifier.fillMaxSize().pointerInput(photo.id) { detectTapGestures(onTap = { onTap() }) },
        contentAlignment = Alignment.Center,
    ) {
        BoxWithConstraints(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            val width = photo.meta.width?.takeIf { it > 0 }
            val height = photo.meta.height?.takeIf { it > 0 }
            val ratio = if (width != null && height != null) width.toFloat() / height else 16f / 9f
            val container = maxWidth.value / maxHeight.value
            val fit = Modifier.aspectRatio(ratio, matchHeightConstraintsFirst = ratio < container)
            AndroidView(
                modifier = fit,
                factory = { context ->
                    TextureView(context).apply {
                        surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                            override fun onSurfaceTextureAvailable(texture: SurfaceTexture, w: Int, h: Int) {
                                surface = Surface(texture)
                            }

                            override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, w: Int, h: Int) = Unit

                            override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
                                surface?.release()
                                surface = null
                                return true
                            }

                            override fun onSurfaceTextureUpdated(texture: SurfaceTexture) = Unit
                        }
                    }
                },
            )
            if (!rendering && thumbnail != null) {
                Image(thumbnail, null, contentScale = ContentScale.Fit, modifier = fit)
            }
        }

        error?.let { Message(it) }
        DelayedSpinner(visible = error == null && ((active && !rendering) || buffering))

        if (chrome && error == null) {
            if (prepared && !(buffering || (active && !rendering && playing))) {
                Box(
                    Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(Color(0x66000000))
                        .pointerInput(Unit) { detectTapGestures(onTap = { toggle() }) },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        if (playing) Symbols.PauseFill else Symbols.PlayArrowFill,
                        if (playing) "Pause" else "Play",
                        tint = Color.White,
                        modifier = Modifier.size(36.dp),
                    )
                }
            }
            Row(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(start = 16.dp, end = 16.dp, bottom = 76.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(duration(position / 1000.0), color = Color.White, fontSize = 12.sp)
                Slider(
                    value = if (length > 0) position.toFloat() / length else 0f,
                    onValueChange = {
                        dragging = true
                        position = (it * length).toInt()
                    },
                    onValueChangeFinished = {
                        runCatching { player?.seekTo(position.toLong(), MediaPlayer.SEEK_CLOSEST) }
                        ended = false
                        dragging = false
                    },
                    enabled = prepared,
                    colors = SliderDefaults.colors(
                        thumbColor = Color.White,
                        activeTrackColor = Color.White,
                        inactiveTrackColor = Color(0x55FFFFFF),
                    ),
                    modifier = Modifier.weight(1f).padding(horizontal = 10.dp),
                )
                Text(duration(length / 1000.0), color = Color.White, fontSize = 12.sp)
            }
        }
    }
}
