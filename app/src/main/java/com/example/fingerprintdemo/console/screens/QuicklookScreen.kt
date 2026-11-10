package com.example.fingerprintdemo.console.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Face
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import com.example.fingerprintdemo.console.DrawingPad
import com.example.fingerprintdemo.console.PrimaryButton
import com.example.fingerprintdemo.console.ScreenHeader
import com.example.fingerprintdemo.console.drawingTooSimple
import com.example.fingerprintdemo.console.promptBiometric
import com.example.fingerprintdemo.console.rememberDrawingState
import com.example.fingerprintdemo.ui.theme.CardBg
import com.example.fingerprintdemo.ui.theme.Danger
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Line
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.MintDim
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun QuicklookScreen() {
    val activity = LocalContext.current as FragmentActivity
    var faceStatus by remember { mutableStateOf("Your user taps this. The OS biometric prompt appears.") }
    var faceOk by remember { mutableStateOf<Boolean?>(null) }
    val drawing = rememberDrawingState()
    var samples by remember { mutableIntStateOf(0) }
    var drawStatus by remember { mutableStateOf("Draw with your finger.") }
    var drawOk by remember { mutableStateOf<Boolean?>(null) }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        ScreenHeader(
            title = "Quicklook",
            lede = "Try Face ID and the drawing pad exactly as your app’s user will see them.",
        )

        SheetCard {
            Text("ADAPTIVEAUTH", color = MintDark, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
            Text("Confirm it’s you", fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
            Text(
                "Sign-in is from a new location. Use Face ID or your device fingerprint to continue.",
                color = Muted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
            )
            Box(
                Modifier
                    .size(112.dp)
                    .border(2.dp, if (faceOk == true) MintDark else Line, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Outlined.Face, contentDescription = null, modifier = Modifier.size(44.dp), tint = Ink)
            }
            PrimaryButton("Use Face ID / fingerprint", Modifier.fillMaxWidth()) {
                promptBiometric(
                    activity,
                    onSuccess = {
                        faceOk = true
                        faceStatus = "Biometric matched. This is the success state your user sees."
                    },
                    onFail = { reason ->
                        faceOk = false
                        faceStatus = reason
                    },
                )
            }
            Text(
                faceStatus,
                color = when (faceOk) {
                    true -> MintDark
                    false -> Danger
                    null -> Muted
                },
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
            )
        }

        SheetCard {
            Text("ADAPTIVEAUTH", color = MintDark, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
            Text(
                if (samples >= 3) "Redraw to verify" else "Enroll your drawing",
                fontWeight = FontWeight.SemiBold,
                fontSize = 20.sp,
            )
            Text(
                if (samples >= 3) {
                    "This is the verify screen. The user redraws the enrolled pattern."
                } else {
                    "Draw the same secret pattern 3 times. This is what your user sees during setup."
                },
                color = Muted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(3) { i ->
                    Box(
                        Modifier
                            .size(8.dp)
                            .background(
                                if (i < samples) MintDark else if (i == samples) Ink else Line,
                                CircleShape,
                            ),
                    )
                }
            }
            DrawingPad(drawing)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        drawing.clear()
                        drawStatus = "Pad cleared."
                        drawOk = null
                    },
                    modifier = Modifier.weight(1f),
                ) { Text("Clear") }
                PrimaryButton(
                    text = if (samples >= 3) "Verify drawing" else "Save sample ${samples + 1} / 3",
                    modifier = Modifier.weight(1f),
                ) {
                    val reason = drawingTooSimple(drawing.snapshot())
                    if (reason != null) {
                        drawOk = false
                        drawStatus = reason
                    } else if (samples < 3) {
                        samples += 1
                        drawing.clear()
                        drawOk = true
                        drawStatus = "Sample $samples saved. Draw the same shape again."
                    } else {
                        drawOk = true
                        drawStatus = "Pattern accepted. In production this returns a 2-minute signed token."
                    }
                }
            }
            Text(
                drawStatus,
                color = when (drawOk) {
                    true -> MintDark
                    false -> Danger
                    null -> Muted
                },
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun SheetCard(content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .background(CardBg, RoundedCornerShape(22.dp))
            .border(1.dp, Line, RoundedCornerShape(22.dp))
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            Modifier
                .size(width = 36.dp, height = 4.dp)
                .background(Line, RoundedCornerShape(99.dp)),
        )
        content()
    }
}
