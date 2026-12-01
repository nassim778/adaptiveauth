package com.example.fingerprintdemo.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private val AdaptiveLight = lightColorScheme(
    primary = MintDark,
    onPrimary = Color.White,
    primaryContainer = MintSoft,
    onPrimaryContainer = Color(0xFF053D2E),
    secondary = Mint,
    onSecondary = InkDeep,
    secondaryContainer = MintSoft,
    onSecondaryContainer = Color(0xFF053D2E),
    background = PageBg,
    onBackground = Ink,
    surface = CardBg,
    onSurface = Ink,
    surfaceVariant = CodeBg,
    onSurfaceVariant = Muted,
    surfaceContainer = CardBg,
    surfaceContainerHigh = CardBg,
    outline = Color(0xFFD0D5DD),
    outlineVariant = Line,
    error = Danger,
)

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(26.dp),
)

@Composable
fun FingerprintDemoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AdaptiveLight,
        typography = Typography,
        shapes = AppShapes,
        content = content,
    )
}
