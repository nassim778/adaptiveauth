package tn.isg.portal.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import tn.isg.portal.ENROLL_SAMPLES
import tn.isg.portal.Stage
import tn.isg.portal.UiState
import tn.isg.portal.net.Drawing

@Composable
fun SecondFactorScreen(
    state: UiState,
    onSubmit: (Drawing) -> Unit,
    onClear: () -> Unit,
    onCancel: () -> Unit,
) {
    val enrolling = state.stage == Stage.Enroll
    // A fresh pad whenever the view model asks for one (after each sample, error, etc.)
    val pad = remember(state.padVersion) { DrawingPadState() }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        BrandHeader(
            title = if (enrolling) "Set up your drawing" else "Confirm it's you",
            subtitle = if (enrolling) "Draw a personal pattern $ENROLL_SAMPLES times. You'll redraw it when signing in from a new place."
            else "Redraw the personal pattern you set up.",
        )
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            state.error?.let { Banner(it, error = true) }
            state.notice?.let { Banner(it, error = false) }

            if (enrolling) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StepDots(done = state.samplesSaved, total = ENROLL_SAMPLES)
                    Text(
                        "Drawing ${minOf(state.samplesSaved + 1, ENROLL_SAMPLES)} of $ENROLL_SAMPLES",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }

            SoftCard(padding = 12) {
                DrawingPad(
                    state = pad,
                    enabled = !state.busy,
                    modifier = Modifier.fillMaxWidth().aspectRatio(1.2f),
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(
                    onClick = { pad.clear(); onClear() },
                    enabled = !state.busy,
                    shape = MaterialTheme.shapes.medium,
                    modifier = Modifier.weight(1f).height(54.dp),
                ) {
                    Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                    Text("Clear", modifier = Modifier.padding(start = 6.dp), style = MaterialTheme.typography.labelLarge)
                }
                MainButton(
                    if (enrolling) "Save drawing" else "Verify",
                    busy = state.busy,
                    enabled = !pad.isEmpty,
                    onClick = { onSubmit(pad.snapshot()) },
                    modifier = Modifier.weight(1.4f),
                )
            }

            Text(
                "Tip: use a shape with curves, not a single line. Only the shape's features are stored, never your drawing.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.outline,
            )
            TextButton(onClick = onCancel, enabled = !state.busy, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                Text("Cancel and go back")
            }
        }
    }
}
