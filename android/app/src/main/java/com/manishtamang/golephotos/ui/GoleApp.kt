package com.manishtamang.golephotos.ui

import android.widget.Toast
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import com.manishtamang.golephotos.GoleViewModel
import com.manishtamang.golephotos.Phase

@Composable
fun GoleApp(vm: GoleViewModel) {
    val context = LocalContext.current
    var viewing by remember { mutableStateOf<Pair<List<String>, Int>?>(null) }

    LaunchedEffect(vm.notice) {
        vm.notice?.let {
            Toast.makeText(context, it, Toast.LENGTH_SHORT).show()
            vm.notice = null
        }
    }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        when (val phase = vm.phase) {
            Phase.Starting, Phase.Opening -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
            is Phase.SignedOut -> SignInScreen(vm, error = phase.error, pending = false)
            Phase.SigningIn -> SignInScreen(vm, error = null, pending = true)
            is Phase.Failed -> FailedScreen(phase.message, onRetry = vm::retry, onSignOut = vm::signOut)
            Phase.Ready -> {
                LibraryScreen(vm, onOpen = { ids, index -> viewing = ids to index })
                viewing?.let { (ids, index) ->
                    val vault = vm.vault ?: return@let
                    val byId = vm.photos.associateBy { it.id }
                    val photos = ids.mapNotNull(byId::get)
                    if (photos.isEmpty()) viewing = null
                    else ViewerScreen(photos, index.coerceIn(0, photos.lastIndex), vault, vm, onClose = { viewing = null })
                }
            }
        }
    }
}
