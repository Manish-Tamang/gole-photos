package com.manishtamang.golephotos.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manishtamang.golephotos.data.Photo
import com.manishtamang.golephotos.data.Vault
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class Grouping { Captured, Uploaded, None }

private sealed interface Entry {
    val key: String

    data class Header(val label: String, val ids: List<String>) : Entry {
        override val key = "h:$label"
    }

    data class Tile(val photo: Photo) : Entry {
        override val key = photo.id
    }
}

private fun Grouping.time(photo: Photo) = if (this == Grouping.Uploaded) photo.uploadedAt else photo.capturedAt

private fun entries(photos: List<Photo>, grouping: Grouping): List<Entry> {
    if (grouping == Grouping.None) return photos.map(Entry::Tile)
    val out = mutableListOf<Entry>()
    var start = -1
    var current: String? = null
    fun close() {
        if (start < 0) return
        val header = out[start] as Entry.Header
        out[start] = header.copy(ids = out.subList(start + 1, out.size).map { it.key })
    }
    for (photo in photos) {
        val label = dayLabel(dayOf(grouping.time(photo)))
        if (label != current) {
            close()
            start = out.size
            out += Entry.Header(label, emptyList())
            current = label
        }
        out += Entry.Tile(photo)
    }
    close()
    return out
}

@Composable
fun PhotoGrid(
    photos: List<Photo>,
    vault: Vault,
    grouping: Grouping,
    selected: Set<String>,
    onSelected: (Set<String>) -> Unit,
    onOpen: (Photo) -> Unit,
    modifier: Modifier = Modifier,
    state: LazyGridState = rememberLazyGridState(),
    badge: ((Photo) -> String?)? = null,
    header: (LazyGridScope.() -> Unit)? = null,
) {
    val grid = remember(photos, grouping) { entries(photos, grouping) }
    val selecting = selected.isNotEmpty()
    Box(modifier.fillMaxSize()) {
        LazyVerticalGrid(
            state = state,
            columns = GridCells.Adaptive(92.dp),
            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(2.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(2.dp),
            contentPadding = PaddingValues(bottom = 112.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            header?.invoke(this)
            items(grid, key = { it.key }, span = { if (it is Entry.Header) GridItemSpan(maxLineSpan) else GridItemSpan(1) }) { entry ->
                when (entry) {
                    is Entry.Header -> DayHeader(entry, selecting, selected, onSelected)
                    is Entry.Tile -> {
                        val photo = entry.photo
                        PhotoTile(
                            photo = photo,
                            vault = vault,
                            selecting = selecting,
                            selected = photo.id in selected,
                            badge = badge?.invoke(photo),
                            onClick = {
                                if (selecting) onSelected(selected.toggle(photo.id)) else onOpen(photo)
                            },
                            onLongClick = { onSelected(selected.toggle(photo.id)) },
                        )
                    }
                }
            }
        }
        if (grouping != Grouping.None) {
            ScrollDateChip(state, grid, Modifier.align(Alignment.TopCenter).padding(top = 12.dp))
            FastScroller(state, grid, grouping, Modifier.align(Alignment.TopEnd))
        }
    }
}

private fun Set<String>.toggle(id: String) = if (id in this) this - id else this + id

@Composable
private fun DayHeader(header: Entry.Header, selecting: Boolean, selected: Set<String>, onSelected: (Set<String>) -> Unit) {
    val all = header.ids.isNotEmpty() && selected.containsAll(header.ids)
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(enabled = selecting) { onSelected(if (all) selected - header.ids.toSet() else selected + header.ids) }
            .padding(start = 16.dp, top = 20.dp, bottom = 10.dp, end = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (selecting) {
            Icon(
                if (all) Symbols.CheckCircleFill else Symbols.RadioButtonUnchecked,
                null,
                tint = if (all) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(20.dp),
            )
            Spacer(Modifier.width(10.dp))
        }
        Text(header.label, style = MaterialTheme.typography.titleSmall)
    }
}

private val badgeShadow = Shadow(Color(0x99000000), blurRadius = 6f)
private val bottomShade = Brush.verticalGradient(listOf(Color.Transparent, Color(0x99000000)))

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun PhotoTile(
    photo: Photo,
    vault: Vault,
    selecting: Boolean,
    selected: Boolean,
    badge: String?,
    onClick: () -> Unit,
    onLongClick: () -> Unit,
) {
    val bitmap = rememberThumbnail(photo, vault)
    val fade = remember(photo.id) { Animatable(if (vault.cachedThumbnail(photo) != null) 1f else 0f) }
    LaunchedEffect(bitmap) {
        if (bitmap != null) fade.animateTo(1f, tween(200))
    }
    val inset by animateDpAsState(if (selected) 12.dp else 0.dp, tween(150), label = "inset")
    val corner by animateDpAsState(if (selected) 12.dp else 0.dp, tween(150), label = "corner")
    Box(
        Modifier
            .aspectRatio(1f)
            .background(if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent)
            .combinedClickable(onClick = onClick, onLongClick = onLongClick),
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .padding(inset)
                .clip(RoundedCornerShape(corner))
                .background(MaterialTheme.colorScheme.surfaceVariant),
        ) {
            if (bitmap != null) {
                Image(
                    bitmap,
                    contentDescription = photo.meta.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().graphicsLayer { alpha = fade.value },
                )
            }
            if (photo.isVideo) {
                Row(Modifier.align(Alignment.TopEnd).padding(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        duration(photo.meta.duration),
                        color = Color.White,
                        style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium, shadow = badgeShadow),
                    )
                    Spacer(Modifier.width(3.dp))
                    Icon(Symbols.PlayCircleFill, null, tint = Color.White, modifier = Modifier.size(16.dp))
                }
            }
            if (badge != null) {
                Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(bottomShade).padding(6.dp)) {
                    Text(badge, color = Color.White, style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium, shadow = badgeShadow))
                }
            } else if (photo.favorite) {
                Icon(Symbols.StarFill, null, tint = Color.White, modifier = Modifier.align(Alignment.BottomStart).padding(6.dp).size(16.dp))
            }
        }
        if (selecting) {
            Icon(
                if (selected) Symbols.CheckCircleFill else Symbols.RadioButtonUnchecked,
                if (selected) "Selected" else "Not selected",
                tint = if (selected) MaterialTheme.colorScheme.primary else Color.White,
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(4.dp)
                    .size(22.dp)
                    .clip(CircleShape)
                    .background(if (selected) MaterialTheme.colorScheme.surface else Color(0x33000000)),
            )
        }
    }
}

@Composable
private fun ScrollDateChip(state: LazyGridState, grid: List<Entry>, modifier: Modifier) {
    val labels = remember(grid) {
        val map = HashMap<Any, String>(grid.size)
        var current = ""
        grid.forEach { entry ->
            if (entry is Entry.Header) current = entry.label
            map[entry.key] = current
        }
        map
    }
    val label by remember(labels) {
        derivedStateOf { state.layoutInfo.visibleItemsInfo.firstNotNullOfOrNull { labels[it.key] } }
    }
    var shown by remember { mutableStateOf(false) }
    val scrolling = state.isScrollInProgress
    LaunchedEffect(scrolling) {
        if (scrolling) {
            shown = true
        } else {
            delay(1200)
            shown = false
        }
    }
    var last by remember { mutableStateOf("") }
    LaunchedEffect(label) { label?.let { last = it } }
    val text = label ?: last
    AnimatedVisibility(
        shown && state.canScrollBackward && text.isNotEmpty(),
        enter = fadeIn(tween(150)) + slideInVertically(tween(150)) { -it / 2 },
        exit = fadeOut(tween(250)) + slideOutVertically(tween(250)) { -it / 2 },
        modifier = modifier,
    ) {
        Surface(
            shape = RoundedCornerShape(50),
            color = MaterialTheme.colorScheme.surface,
            contentColor = MaterialTheme.colorScheme.onSurface,
            shadowElevation = 4.dp,
        ) {
            Text(text, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(horizontal = 22.dp, vertical = 10.dp))
        }
    }
}

@Composable
private fun FastScroller(state: LazyGridState, grid: List<Entry>, grouping: Grouping, modifier: Modifier) {
    if (grid.size < 80) return
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    var dragging by remember { mutableStateOf(false) }
    var fraction by remember { mutableFloatStateOf(0f) }
    var shown by remember { mutableStateOf(false) }
    val scrolling = state.isScrollInProgress

    LaunchedEffect(scrolling, dragging) {
        if (scrolling || dragging) {
            shown = true
        } else {
            delay(1500)
            shown = false
        }
    }

    val photoAt = remember(grid) {
        val nearest = IntArray(grid.size)
        var last = -1
        for (index in grid.indices.reversed()) {
            if (grid[index] is Entry.Tile) last = index
            nearest[index] = last
        }
        nearest
    }
    fun timeAt(index: Int): Long? {
        val at = photoAt.getOrNull(index.coerceIn(0, grid.lastIndex))?.takeIf { it >= 0 } ?: return null
        return grouping.time((grid[at] as Entry.Tile).photo)
    }
    val years = remember(grid) {
        val marks = mutableListOf<Pair<Float, String>>()
        var previous: Int? = null
        grid.forEachIndexed { index, entry ->
            if (entry is Entry.Tile) {
                val year = dayOf(grouping.time(entry.photo)).year
                if (year != previous) {
                    marks += index.toFloat() / grid.lastIndex to year.toString()
                    previous = year
                }
            }
        }
        marks
    }

    BoxWithConstraints(modifier.fillMaxHeight().width(160.dp).padding(vertical = 8.dp)) {
        val thumbHeight = 48.dp
        val trackPx = with(density) { (maxHeight - thumbHeight).toPx() }.coerceAtLeast(1f)
        val current = if (dragging) fraction else (state.firstVisibleItemIndex.toFloat() / grid.lastIndex).coerceIn(0f, 1f)
        val y = (current * trackPx).roundToInt()

        AnimatedVisibility(dragging, enter = fadeIn(), exit = fadeOut(), modifier = Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxSize()) {
                var lastY = -1000
                years.forEach { (at, year) ->
                    val markY = (at * trackPx).roundToInt()
                    if (markY - lastY > with(density) { 28.dp.toPx() }) {
                        lastY = markY
                        Text(
                            year,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .offset { IntOffset(0, markY + with(density) { 14.dp.roundToPx() }) }
                                .padding(end = 56.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(MaterialTheme.colorScheme.surfaceContainer)
                                .padding(horizontal = 6.dp, vertical = 2.dp),
                        )
                    }
                }
            }
        }

        AnimatedVisibility(
            shown,
            enter = fadeIn(tween(120)),
            exit = fadeOut(tween(300)),
            modifier = Modifier.align(Alignment.TopEnd).offset { IntOffset(0, y) },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (dragging) {
                    val label = timeAt((fraction * grid.lastIndex).roundToInt())?.let(::monthLabel).orEmpty()
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shadowElevation = 2.dp,
                    ) {
                        Text(
                            label,
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                }
                Surface(
                    shape = RoundedCornerShape(topStart = 24.dp, bottomStart = 24.dp),
                    color = if (dragging) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
                    shadowElevation = 3.dp,
                    modifier = Modifier
                        .size(width = 40.dp, height = thumbHeight)
                        .pointerInput(grid) {
                            detectVerticalDragGestures(
                                onDragStart = {
                                    fraction = (state.firstVisibleItemIndex.toFloat() / grid.lastIndex).coerceIn(0f, 1f)
                                    dragging = true
                                },
                                onDragEnd = { dragging = false },
                                onDragCancel = { dragging = false },
                                onVerticalDrag = { change, amount ->
                                    change.consume()
                                    fraction = (fraction + amount / trackPx).coerceIn(0f, 1f)
                                    val target = (fraction * grid.lastIndex).roundToInt()
                                    scope.launch { state.scrollToItem(target) }
                                },
                            )
                        },
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Symbols.UnfoldMore,
                            "Scroll by date",
                            tint = if (dragging) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(20.dp).height(20.dp),
                        )
                    }
                }
            }
        }
    }
}
