package com.example.fingerprintdemo.console

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Done
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.ui.theme.CardBg
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.InkDeep
import com.example.fingerprintdemo.ui.theme.Line
import com.example.fingerprintdemo.ui.theme.Mint
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.MintSoft
import com.example.fingerprintdemo.ui.theme.Muted
import kotlinx.coroutines.delay

private val CardShape = RoundedCornerShape(18.dp)

@Composable
fun ConsoleCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .shadow(2.dp, CardShape, ambientColor = InkDeep.copy(alpha = 0.06f), spotColor = InkDeep.copy(alpha = 0.10f))
            .background(CardBg, CardShape)
            .border(1.dp, Line, CardShape)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = { content() },
    )
}

@Composable
fun CopyRow(label: String, hint: String, value: String) {
    val context = LocalContext.current
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) { if (copied) { delay(1500); copied = false } }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.titleSmall, color = Ink)
        Text(hint, fontSize = 12.sp, color = Muted)
        Row(
            Modifier
                .fillMaxWidth()
                .background(CodeBg, RoundedCornerShape(12.dp))
                .border(1.dp, Line, RoundedCornerShape(12.dp))
                .padding(start = 12.dp, top = 4.dp, bottom = 4.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                value,
                modifier = Modifier.weight(1f).padding(vertical = 8.dp),
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
                color = MintDark,
                maxLines = 2,
            )
            OutlinedButton(
                onClick = { copy(context, value); copied = true },
                shape = RoundedCornerShape(10.dp),
                contentPadding = ButtonDefaults.TextButtonContentPadding,
                modifier = Modifier.height(36.dp),
            ) {
                Icon(if (copied) Icons.Outlined.Done else Icons.Outlined.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Text(if (copied) "Copied" else "Copy", fontSize = 12.sp, modifier = Modifier.padding(start = 6.dp))
            }
        }
    }
}

/** "2026-11-18T10:05:31.123+00:00" -> "2026-11-18" */
fun shortDate(iso: String): String = iso.take(10)

/** "2026-11-18T10:05:31.123+00:00" -> "2026-11-18 10:05 UTC" (timestamps from the API are UTC) */
fun shortDateTime(iso: String): String =
    if (iso.length >= 16) iso.take(10) + " " + iso.substring(11, 16) + " UTC" else iso

fun copy(context: Context, text: String) {
    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clipboard.setPrimaryClip(ClipData.newPlainText("AdaptiveAuth", text))
}

@Composable
fun PrimaryButton(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(50.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = Mint,
            contentColor = InkDeep,
            disabledContainerColor = Mint.copy(alpha = 0.28f),
            disabledContentColor = InkDeep.copy(alpha = 0.45f),
        ),
        shape = RoundedCornerShape(14.dp),
        elevation = ButtonDefaults.buttonElevation(defaultElevation = 1.dp),
    ) {
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun ScreenHeader(title: String, lede: String) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            Modifier.background(MintSoft, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(6.dp).background(Mint, CircleShape))
            Text(
                "ADAPTIVE 2FA  ·  DEVELOPER",
                style = MaterialTheme.typography.labelSmall,
                color = MintDark,
                modifier = Modifier.padding(start = 6.dp),
            )
        }
        Text(title, style = MaterialTheme.typography.headlineSmall, color = Ink)
        Text(lede, color = Muted, fontSize = 14.sp, lineHeight = 20.sp)
    }
}

/** The AdaptiveAuth shield-with-keyhole mark, drawn in code so it stays crisp at any size. */
@Composable
fun BrandMark(size: Dp = 36.dp, tile: Boolean = true) {
    Box(
        Modifier
            .size(size)
            .then(if (tile) Modifier.background(InkDeep, RoundedCornerShape(size * 0.28f)) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.size(size * 0.72f)) {
            val w = this.size.width
            val h = this.size.height
            fun p(x: Float, y: Float) = Offset(x / 54f * w, y / 54f * h) // shield designed on a 54 grid
            val shield = Path().apply {
                moveTo(p(27f, 0f).x, p(27f, 0f).y)
                lineTo(p(50f, 8.5f).x, p(50f, 8.5f).y)
                lineTo(p(50f, 25f).x, p(50f, 25f).y)
                cubicTo(p(50f, 39.5f).x, p(50f, 39.5f).y, p(40f, 49.5f).x, p(40f, 49.5f).y, p(27f, 54f).x, p(27f, 54f).y)
                cubicTo(p(14f, 49.5f).x, p(14f, 49.5f).y, p(4f, 39.5f).x, p(4f, 39.5f).y, p(4f, 25f).x, p(4f, 25f).y)
                lineTo(p(4f, 8.5f).x, p(4f, 8.5f).y)
                close()
            }
            drawPath(shield, Mint)
            drawCircle(InkDeep, radius = 6.5f / 54f * w, center = p(27f, 22f))
            val slot = Path().apply {
                moveTo(p(24f, 26f).x, p(24f, 26f).y)
                lineTo(p(30f, 26f).x, p(30f, 26f).y)
                lineTo(p(31.5f, 38f).x, p(31.5f, 38f).y)
                lineTo(p(22.5f, 38f).x, p(22.5f, 38f).y)
                close()
            }
            drawPath(slot, InkDeep)
        }
    }
}

/** Small colored status pill. */
@Composable
fun Pill(text: String, fg: Color, bg: Color) {
    Text(
        text,
        style = MaterialTheme.typography.labelMedium,
        color = fg,
        modifier = Modifier.background(bg, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}
