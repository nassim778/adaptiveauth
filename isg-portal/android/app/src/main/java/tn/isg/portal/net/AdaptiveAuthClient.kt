package tn.isg.portal.net

import org.json.JSONArray
import org.json.JSONObject
import tn.isg.portal.BuildConfig

data class GeoPoint(val lat: Double, val lng: Double)

/** One point of a stroke: canvas coordinates (any unit) and a timestamp in ms. */
data class StrokePoint(val x: Float, val y: Float, val t: Long)
typealias Drawing = List<List<StrokePoint>>

/**
 * AdaptiveAuth client endpoints, called directly from the app with the PUBLIC key.
 * The resulting token is worthless on its own: the portal backend verifies it with the secret key.
 */
object AdaptiveAuthClient {
    private val base = BuildConfig.ADAPTIVE_AUTH_URL
    private val headers = mapOf("x-public-key" to BuildConfig.ADAPTIVE_AUTH_PUBLIC_KEY)

    /** factor = "drawing" or "face" (passkey). For "face", returns the WebAuthn creation options. */
    suspend fun enrollStart(sessionId: String, factor: String): JSONObject =
        Http.request("POST", "$base/enroll-start", JSONObject().put("sessionId", sessionId).put("factor", factor), headers)

    /** Sends the passkey created by Android (registrationResponseJson); returns the AdaptiveAuth token. */
    suspend fun enrollCompletePasskey(sessionId: String, registrationJson: String): String {
        val body = JSONObject().put("sessionId", sessionId).put("factor", "face").put("credential", JSONObject(registrationJson))
        return Http.request("POST", "$base/enroll-complete", body, headers).getString("token")
    }

    /** Sends the 3 enrollment samples; returns the AdaptiveAuth token. */
    suspend fun enrollComplete(sessionId: String, samples: List<Drawing>): String {
        val body = JSONObject()
            .put("sessionId", sessionId)
            .put("factor", "drawing")
            .put("samples", JSONArray(samples.map { toJson(it) }))
        return Http.request("POST", "$base/enroll-complete", body, headers).getString("token")
    }

    /** Returns { method, options } — options are the WebAuthn request options when method is "face". */
    suspend fun verifyStart(sessionId: String): JSONObject =
        Http.request("POST", "$base/verify-start", JSONObject().put("sessionId", sessionId), headers)

    /** Sends the passkey assertion from Android (authenticationResponseJson); returns the AdaptiveAuth token. */
    suspend fun verifyCompletePasskey(sessionId: String, assertionJson: String, location: GeoPoint?): String {
        val body = JSONObject().put("sessionId", sessionId).put("credential", JSONObject(assertionJson))
        location?.let { body.put("location", JSONObject().put("lat", it.lat).put("lng", it.lng)) }
        val res = Http.request("POST", "$base/verify-complete", body, headers)
        if (!res.optBoolean("success")) throw ApiException(400, res.optString("error", "Verification failed"), res)
        return res.getString("token")
    }

    /** Compares the drawing with the enrolled pattern; returns the AdaptiveAuth token on success. */
    suspend fun verifyComplete(sessionId: String, drawing: Drawing, location: GeoPoint?): String {
        val body = JSONObject().put("sessionId", sessionId).put("drawing", toJson(drawing))
        location?.let { body.put("location", JSONObject().put("lat", it.lat).put("lng", it.lng)) }
        val res = Http.request("POST", "$base/verify-complete", body, headers)
        if (!res.optBoolean("success")) throw ApiException(400, res.optString("error", "Verification failed"), res)
        return res.getString("token")
    }

    private fun toJson(drawing: Drawing): JSONArray = JSONArray(
        drawing.map { stroke ->
            JSONArray(stroke.map { p -> JSONObject().put("x", p.x.toDouble()).put("y", p.y.toDouble()).put("t", p.t) })
        }
    )
}
