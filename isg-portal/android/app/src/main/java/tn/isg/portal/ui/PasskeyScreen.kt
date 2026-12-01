package tn.isg.portal.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import tn.isg.portal.UiState

/** Shown while the phone's fingerprint / face prompt is up, and to retry if it was dismissed. */
@Composable
fun PasskeyScreen(state: UiState, onRetry: () -> Unit, onUseOther: (() -> Unit)?, onCancel: () -> Unit) {
    val waiting = state.busy || state.passkeyRequest != null
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        BrandHeader(
            title = if (state.passkeyEnrolling) "Set up fingerprint or face" else "Confirm it's you",
            subtitle = if (state.passkeyEnrolling) "Your phone will ask for your fingerprint or face." else "Use your fingerprint or face to continue.",
        )
        Column(
            Modifier.padding(24.dp).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            state.error?.let { Banner(it, error = true) }
            state.notice?.let { Banner(it, error = false) }

            Box(
                Modifier.padding(top = 8.dp).size(132.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier.size(92.dp).background(HeaderBrush, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Filled.Lock, contentDescription = null, tint = IsgGold, modifier = Modifier.size(44.dp))
                }
            }
            if (waiting) {
                CircularProgressIndicator(Modifier.size(32.dp))
                Text("Waiting for your phone…", style = MaterialTheme.typography.bodyLarge)
            } else {
                Text(
                    "Tap below to open the fingerprint / face prompt again.",
                    style = MaterialTheme.typography.bodyLarge,
                    textAlign = TextAlign.Center,
                )
                MainButton("Use fingerprint or face", busy = false, enabled = true, onClick = onRetry)
            }
            if (onUseOther != null) {
                TextButton(onClick = onUseOther, enabled = !waiting) { Text("Choose another method") }
            }
            TextButton(onClick = onCancel, enabled = !state.busy) { Text("Cancel and go back") }
        }
    }
}
