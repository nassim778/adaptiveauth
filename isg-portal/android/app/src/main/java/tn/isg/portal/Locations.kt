package tn.isg.portal

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationManager
import android.os.Build
import androidx.core.content.ContextCompat
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import tn.isg.portal.net.GeoPoint
import kotlin.coroutines.resume

/** Where the student says they are logging in from (demo switch for presentations). */
data class LoginPlace(val label: String, val detail: String, val point: GeoPoint?) {
    val usesGps get() = point == null
}

val LOGIN_PLACES = listOf(
    LoginPlace("ISG Tunis campus", "Le Bardo, Tunis", GeoPoint(36.8115, 10.1340)),
    LoginPlace("Tunis city centre", "about 5 km from campus", GeoPoint(36.8008, 10.1800)),
    LoginPlace("Sousse", "about 120 km away", GeoPoint(35.8256, 10.6084)),
    LoginPlace("Paris, France", "about 1,500 km away", GeoPoint(48.8566, 2.3522)),
    LoginPlace("My real location", "uses this phone's GPS", null),
)

/** Best-effort device location (coarse). Returns null if unavailable or not permitted. */
@SuppressLint("MissingPermission")
suspend fun currentDeviceLocation(context: Context): GeoPoint? {
    val granted = ContextCompat.checkSelfPermission(context, android.Manifest.permission.ACCESS_COARSE_LOCATION) ==
        android.content.pm.PackageManager.PERMISSION_GRANTED
    if (!granted) return null
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val providers = lm.getProviders(true)
    val provider = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).firstOrNull { it in providers }
        ?: return null

    val fresh: Location? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        withTimeoutOrNull(8_000) {
            suspendCancellableCoroutine { cont ->
                lm.getCurrentLocation(provider, null, ContextCompat.getMainExecutor(context)) { loc -> cont.resume(loc) }
            }
        }
    } else null

    val loc = fresh ?: providers.mapNotNull { lm.getLastKnownLocation(it) }.maxByOrNull { it.time }
    return loc?.let { GeoPoint(it.latitude, it.longitude) }
}
