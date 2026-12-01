package tn.isg.portal.ui

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// ISG brand: deep navy + gold, with a calm blue-grey page.
val IsgNavy = Color(0xFF0B3C68)
val IsgNavyDeep = Color(0xFF062541)
val IsgBlue = Color(0xFF1D5FA0)
val IsgGold = Color(0xFFF2B705)
val IsgGoldSoft = Color(0xFFFFF4D1)
val PageBg = Color(0xFFF3F6FA)
val Ink = Color(0xFF0E1B2B)
val InkSoft = Color(0xFF51627A)
val Hairline = Color(0xFFE1E7EF)
val Success = Color(0xFF117A50)
val SuccessSoft = Color(0xFFE3F4EC)
val Danger = Color(0xFFB3261E)
val DangerSoft = Color(0xFFFDECEA)

/** Navy gradient used by every screen header. */
val HeaderBrush = Brush.linearGradient(listOf(IsgNavyDeep, IsgNavy, IsgBlue))

private val Colors = lightColorScheme(
    primary = IsgNavy,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE8F6),
    onPrimaryContainer = IsgNavyDeep,
    secondary = Color(0xFF8A6A00),
    secondaryContainer = IsgGoldSoft,
    onSecondaryContainer = Color(0xFF3B2D00),
    background = PageBg,
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    surfaceVariant = Color(0xFFEEF2F7),
    onSurfaceVariant = InkSoft,
    outline = Color(0xFF7A8899),
    outlineVariant = Hairline,
    error = Danger,
    errorContainer = DangerSoft,
    onErrorContainer = Color(0xFF8C1D18),
)

private val Type = Typography(
    headlineMedium = TextStyle(fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.3).sp),
    headlineSmall = TextStyle(fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.2).sp),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
    titleSmall = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp),
    labelLarge = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    labelSmall = TextStyle(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp),
)

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun PortalTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = Colors, typography = Type, shapes = AppShapes, content = content)
}
