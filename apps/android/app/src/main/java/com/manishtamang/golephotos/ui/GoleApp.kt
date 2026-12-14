package com.manishtamang.golephotos.ui

import android.widget.Toast
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manishtamang.golephotos.R
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.Phase
import com.manishtamang.golephotos.Route
import androidx.activity.compose.BackHandler

@Composable
fun GoleApp(vm: GoleViewModel) {
    val context = LocalContext.current

    LaunchedEffect(vm.notice) {
        vm.notice?.let {
            Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            vm.notice = null
        }
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        when (val phase = vm.phase) {
            Phase.Starting, Phase.Opening -> Splash()
            is Phase.SignedOut -> SignInScreen(vm, error = phase.error, pending = false)
            Phase.SigningIn -> SignInScreen(vm, error = null, pending = true)
            is Phase.Failed -> FailedScreen(phase.message, onRetry = vm::retry, onSignOut = vm::signOut)
            Phase.Ready -> {
                BackHandler(enabled = vm.stack.isNotEmpty()) { vm.back() }
                when (val route = vm.route) {
                    Route.Home -> HomeScreen(vm)
                    Route.Storage -> StorageScreen(vm)
                    Route.Backup -> BackupScreen(vm)
                    is Route.AddTo -> AddToAlbumScreen(vm, route.album)
                    else -> CollectionScreen(vm, route)
                }
                vm.viewing?.let { viewing ->
                    val vault = vm.vault ?: return@let
                    val photos = remember(vm.photos, viewing.route) { vm.listFor(viewing.route) }
                    if (photos.isEmpty()) {
                        LaunchedEffect(Unit) { vm.viewing = null }
                    } else {
                        ViewerScreen(photos, viewing.startId, viewing.route, vault, vm, onClose = { vm.viewing = null })
                    }
                }
            }
        }
    }
}

@Composable
private fun Splash() {
    val wordmark = remember { Animatable(0f) }
    LaunchedEffect(Unit) { wordmark.animateTo(1f, tween(400)) }
    Box(Modifier.fillMaxSize()) {
        Image(painterResource(R.drawable.ic_splash), contentDescription = "Gole Photos", modifier = Modifier.align(Alignment.Center).size(288.dp))
        Row(
            Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 48.dp)
                .graphicsLayer { alpha = wordmark.value },
        ) {
            Text("Gole", fontWeight = FontWeight.SemiBold, fontSize = 24.sp, color = MaterialTheme.colorScheme.onSurface)
            Text(" Photos", fontSize = 24.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
