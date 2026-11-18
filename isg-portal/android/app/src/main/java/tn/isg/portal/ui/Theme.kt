package tn.isg.portal.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val IsgNavy = Color(0xFF0B3C68)
val IsgGold = Color(0xFFF2B705)

private val Colors = lightColorScheme(
    primary = IsgNavy,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD6E4F5),
    onPrimaryContainer = Color(0xFF062541),
    secondary = Color(0xFF8A6A00),
    secondaryContainer = Color(0xFFFFF0C2),
    onSecondaryContainer = Color(0xFF3B2D00),
    background = Color(0xFFF5F7FA),
    surface = Color.White,
    surfaceVariant = Color(0xFFEEF1F5),
    error = Color(0xFFB3261E),
    errorContainer = Color(0xFFFDECEA),
    onErrorContainer = Color(0xFF8C1D18),
)

@Composable
fun PortalTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = Colors, content = content)
}
