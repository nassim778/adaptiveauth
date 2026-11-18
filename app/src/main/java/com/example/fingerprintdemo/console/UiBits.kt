package com.example.fingerprintdemo.console

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fingerprintdemo.ui.theme.CardBg
import com.example.fingerprintdemo.ui.theme.CodeBg
import com.example.fingerprintdemo.ui.theme.Ink
import com.example.fingerprintdemo.ui.theme.Line
import com.example.fingerprintdemo.ui.theme.Mint
import com.example.fingerprintdemo.ui.theme.MintDark
import com.example.fingerprintdemo.ui.theme.Muted

@Composable
fun ConsoleCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .background(CardBg, RoundedCornerShape(8.dp))
            .border(1.dp, Line, RoundedCornerShape(8.dp))
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = { content() },
    )
}

@Composable
fun CopyRow(label: String, hint: String, value: String) {
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, fontWeight = FontWeight.Medium, fontSize = 13.sp, color = Ink)
        Text(hint, fontSize = 12.sp, color = Muted)
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                value,
                modifier = Modifier
                    .weight(1f)
                    .background(CodeBg, RoundedCornerShape(7.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                fontFamily = FontFamily.Monospace,
                fontSize = 12.sp,
                color = MintDark,
                maxLines = 2,
            )
            OutlinedButton(onClick = { copy(context, value) }) {
                Text("Copy", fontSize = 12.sp)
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
        modifier = modifier,
        colors = ButtonDefaults.buttonColors(containerColor = Mint, contentColor = Ink),
        shape = RoundedCornerShape(7.dp),
    ) {
        Text(text, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun ScreenHeader(title: String, lede: String) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            "ANDROID  ·  ADAPTIVE 2FA",
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = Muted,
            letterSpacing = 1.2.sp,
        )
        Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.SemiBold)
        Text(lede, color = Muted, fontSize = 14.sp, lineHeight = 20.sp)
    }
}
