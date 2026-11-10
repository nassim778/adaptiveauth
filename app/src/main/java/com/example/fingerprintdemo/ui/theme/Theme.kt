package com.example.fingerprintdemo.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val AdaptiveLight = lightColorScheme(
    primary = Mint,
    onPrimary = Color(0xFF0B0B0B),
    secondary = MintDark,
    onSecondary = Color.White,
    background = PageBg,
    onBackground = Ink,
    surface = CardBg,
    onSurface = Ink,
    surfaceVariant = CodeBg,
    onSurfaceVariant = Muted,
    outline = Line,
    error = Danger,
)

@Composable
fun FingerprintDemoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AdaptiveLight,
        typography = Typography,
        content = content,
    )
}
