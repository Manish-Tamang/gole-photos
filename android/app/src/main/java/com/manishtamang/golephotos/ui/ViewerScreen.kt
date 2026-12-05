package com.manishtamang.golephotos.ui

import android.widget.MediaController
import android.widget.VideoView
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault
import java.io.File
import kotlinx.coroutines.CancellationException

private sealed interface PageState {
    data class Loading(val progress: Float) : PageState
    data class Ready(val file: File, val image: ImageBitmap?) : PageState
    data class Failed(val message: String) : PageState
}

@Composable
fun ViewerScreen(photos: List<Photo>, start: Int, vault: Vault, vm: GoleViewModel, onClose: () -> Unit) {
    BackHandler(onBack = onClose)
    val pager = rememberPagerState(initialPage = start) { photos.size }
    val current = photos.getOrNull(pager.currentPage)
    var files by remember { mutableStateOf(mapOf<String, File>()) }
    var confirmDelete by remember { mutableStateOf<Photo?>(null) }
    val scrim = Brush.verticalGradient(listOf(Color(0x99000000), Color.Transparent))
    val bottomScrim = Brush.verticalGradient(listOf(Color.Transparent, Color(0x99000000)))

    DisposableEffect(Unit) {
        onDispose { vault.clearPlainFiles() }
    }

    Box(Modifier.fillMaxSize().background(Color.Black)) {
        HorizontalPager(pager, key = { photos[it].id }, modifier = Modifier.fillMaxSize()) { page ->
            val photo = photos[page]
            ViewerPage(photo, vault, active = page == pager.currentPage) { file ->
                files = files + (photo.id to file)
            }
        }

        Row(
            Modifier.fillMaxWidth().background(scrim).safeDrawingPadding().padding(horizontal = 4.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onClose) { Icon(Symbols.ArrowBack, "Back", tint = Color.White) }
            current?.let {
                Column(Modifier.weight(1f).padding(start = 4.dp)) {
                    Text(fullDate(it.capturedAt), color = Color.White, fontSize = 15.sp)
                    Text(it.meta.name, color = Color(0xCCFFFFFF), fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        current?.let { photo ->
            Row(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(bottomScrim).safeDrawingPadding().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                IconButton(onClick = { vm.setFavorite(photo, !photo.favorite) }) {
                    Icon(if (photo.favorite) Symbols.StarFill else Symbols.Star, if (photo.favorite) "Remove favorite" else "Favorite", tint = Color.White)
                }
                IconButton(onClick = { files[photo.id]?.let { vm.save(photo, it) } }, enabled = files.containsKey(photo.id)) {
                    Icon(Symbols.Download, "Save to device", tint = if (files.containsKey(photo.id)) Color.White else Color(0x66FFFFFF))
                }
                IconButton(onClick = { confirmDelete = photo }) {
                    Icon(Symbols.Delete, "Delete", tint = Color.White)
                }
            }
        }
    }

    confirmDelete?.let { photo ->
        AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text("Delete this ${if (photo.isVideo) "video" else "photo"}?") },
            text = { Text("It will be removed from your library and Sanity. This can't be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = null
                    vm.delete(photo)
                }) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun ViewerPage(photo: Photo, vault: Vault, active: Boolean, onFile: (File) -> Unit) {
    val thumbnail = rememberThumbnail(photo, vault)
    val state by produceState<PageState>(PageState.Loading(0f), photo.id) {
        value = try {
            val file = vault.decryptToFile(photo) { value = PageState.Loading(it) }
            onFile(file)
            PageState.Ready(file, if (photo.isVideo) null else vault.decodeImage(file, 2560)?.asImageBitmap())
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            PageState.Failed(error.message ?: "Could not open this file")
        }
    }

    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        when (val current = state) {
            is PageState.Ready -> when {
                photo.isVideo -> VideoPlayer(current.file, active)
                current.image != null -> ZoomableImage(current.image)
                else -> Message("This format can't be shown on this phone. Save it to open it in another app.")
            }
            is PageState.Loading -> {
                thumbnail?.let { Image(it, null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize()) }
                CircularProgressIndicator(progress = { current.progress.coerceAtLeast(0.05f) }, color = Color.White, trackColor = Color(0x33FFFFFF))
            }
            is PageState.Failed -> Message(current.message)
        }
    }
}

@Composable
private fun Message(text: String) {
    Text(text, color = Color.White, modifier = Modifier.padding(32.dp))
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ZoomableImage(image: ImageBitmap) {
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val transform = rememberTransformableState { zoom, pan, _ ->
        scale = (scale * zoom).coerceIn(1f, 5f)
        offset = if (scale > 1f) offset + pan else Offset.Zero
    }
    Image(
        image,
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = Modifier
            .fillMaxSize()
            .pointerInput(Unit) {
                detectTapGestures(onDoubleTap = {
                    if (scale > 1f) {
                        scale = 1f
                        offset = Offset.Zero
                    } else {
                        scale = 2.5f
                    }
                })
            }
            .transformable(transform, canPan = { scale > 1f })
            .graphicsLayer(scaleX = scale, scaleY = scale, translationX = offset.x, translationY = offset.y),
    )
}

@Composable
private fun VideoPlayer(file: File, active: Boolean) {
    var view by remember { mutableStateOf<VideoView?>(null) }
    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { context ->
            VideoView(context).apply {
                val controller = MediaController(context)
                controller.setAnchorView(this)
                setMediaController(controller)
                setVideoPath(file.path)
                setOnPreparedListener { if (active) start() }
                view = this
            }
        },
        update = { if (active) it.start() else it.pause() },
        onRelease = { it.stopPlayback() },
    )
    DisposableEffect(view) {
        onDispose { view?.stopPlayback() }
    }
}
