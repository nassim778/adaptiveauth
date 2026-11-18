package tn.isg.portal.ui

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

            Text("🔐", fontSize = 64.sp, modifier = Modifier.padding(top = 12.dp))
            if (waiting) {
                CircularProgressIndicator(Modifier.size(32.dp))
                Text("Waiting for your phone…", style = MaterialTheme.typography.bodyLarge)
            } else {
                Text(
                    "Tap below to open the fingerprint / face prompt again.",
                    style = MaterialTheme.typography.bodyLarge,
                    textAlign = TextAlign.Center,
                )
                Button(onClick = onRetry, modifier = Modifier.fillMaxWidth().height(52.dp)) {
                    Text("Use fingerprint or face")
                }
            }
            if (onUseOther != null) {
                TextButton(onClick = onUseOther, enabled = !waiting) { Text("Choose another method") }
            }
            TextButton(onClick = onCancel, enabled = !state.busy) { Text("Cancel and go back") }
        }
    }
}
