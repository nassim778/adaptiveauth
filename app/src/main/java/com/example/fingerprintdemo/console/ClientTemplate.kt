package com.example.fingerprintdemo.console

/**
 * The drop-in Kotlin client shown on the Integrate screen, filled in with the selected app's keys.
 * It mirrors the client the ISG portal sample ships (isg-portal/android/.../net/AdaptiveAuthClient.kt).
 * Generated code avoids '$' string templates so this file can stay a plain Kotlin raw string.
 */
object ClientTemplate {
    const val GRADLE = """// app/build.gradle.kts
dependencies {
    // Passkeys (fingerprint / face). Not needed if you only use the drawing.
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
}"""

    fun client(apiUrl: String, publicKey: String) = """package com.yourapp.auth // change to your package

import android.app.Activity
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * AdaptiveAuth client. Your BACKEND calls create-session with the secret key and gives the app
 * a sessionId when a second factor is needed. Every function here returns a one-time token:
 * send it to your backend, which checks it with /verify-token before logging the user in.
 * Only the PUBLIC key belongs in the app.
 */
object AdaptiveAuth {
    private const val API_URL = "$apiUrl"
    private const val PUBLIC_KEY = "$publicKey"

    class Error(val status: Int, message: String, val body: JSONObject?) : Exception(message)
    data class Point(val x: Float, val y: Float, val t: Long) // t = timestamp in ms

    // ---------- first sign-in: set up a factor ----------

    /** Fingerprint / face: the phone shows its own prompt. */
    suspend fun enrollPasskey(activity: Activity, sessionId: String): String {
        val options = post("enroll-start", JSONObject().put("sessionId", sessionId).put("factor", "face"))
        val request = CreatePublicKeyCredentialRequest(options.toString())
        val response = CredentialManager.create(activity).createCredential(activity, request)
        val json = (response as CreatePublicKeyCredentialResponse).registrationResponseJson
        val body = JSONObject().put("sessionId", sessionId).put("factor", "face").put("credential", JSONObject(json))
        return post("enroll-complete", body).getString("token")
    }

    /** Drawing: exactly 3 samples of the same pattern. Each is a list of strokes. */
    suspend fun enrollDrawing(sessionId: String, samples: List<List<List<Point>>>): String {
        post("enroll-start", JSONObject().put("sessionId", sessionId).put("factor", "drawing"))
        val body = JSONObject().put("sessionId", sessionId).put("factor", "drawing")
            .put("samples", JSONArray(samples.map { drawingJson(it) }))
        return post("enroll-complete", body).getString("token")
    }

    // ---------- unusual location: step-up ----------

    /** Call first. Returns { "method": "face" | "drawing", "options"? }. */
    suspend fun verifyStart(sessionId: String): JSONObject =
        post("verify-start", JSONObject().put("sessionId", sessionId))

    /** method == "face": pass the "options" object from verifyStart. */
    suspend fun verifyPasskey(activity: Activity, sessionId: String, options: JSONObject, lat: Double?, lng: Double?): String {
        val request = GetCredentialRequest(listOf(GetPublicKeyCredentialOption(options.toString())))
        val response = CredentialManager.create(activity).getCredential(activity, request)
        val json = (response.credential as PublicKeyCredential).authenticationResponseJson
        return verifyComplete(JSONObject().put("sessionId", sessionId).put("credential", JSONObject(json)), lat, lng)
    }

    /** method == "drawing". */
    suspend fun verifyDrawing(sessionId: String, drawing: List<List<Point>>, lat: Double?, lng: Double?): String =
        verifyComplete(JSONObject().put("sessionId", sessionId).put("drawing", drawingJson(drawing)), lat, lng)

    // ---------- plumbing ----------

    private suspend fun verifyComplete(body: JSONObject, lat: Double?, lng: Double?): String {
        if (lat != null && lng != null) body.put("location", JSONObject().put("lat", lat).put("lng", lng))
        val res = post("verify-complete", body)
        if (!res.optBoolean("success")) throw Error(400, res.optString("error", "Verification failed"), res)
        return res.getString("token")
    }

    private fun drawingJson(drawing: List<List<Point>>) = JSONArray(drawing.map { stroke ->
        JSONArray(stroke.map { p -> JSONObject().put("x", p.x.toDouble()).put("y", p.y.toDouble()).put("t", p.t) })
    })

    private suspend fun post(path: String, body: JSONObject): JSONObject = withContext(Dispatchers.IO) {
        val conn = URL(API_URL + "/" + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 15_000
            conn.readTimeout = 20_000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("x-public-key", PUBLIC_KEY)
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val ok = conn.responseCode in 200..299
            val text = (if (ok) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrNull()
            if (!ok) throw Error(conn.responseCode, json?.optString("error")?.ifBlank { null } ?: "HTTP " + conn.responseCode, json)
            json ?: JSONObject()
        } finally {
            conn.disconnect()
        }
    }
}"""

    fun backend(apiUrl: String) = """// Your server, after the password check (Node.js example)
const res = await fetch("$apiUrl/create-session", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.ADAPTIVE_AUTH_SECRET_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ userId, location: { lat, lng } }),
});
const { decision, sessionId } = await res.json();
// "allow" -> log in now
// "enroll_required" / "step_up" -> send sessionId to the app

// Later, with the token the app sends back:
const check = await fetch("$apiUrl/verify-token", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.ADAPTIVE_AUTH_SECRET_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ token }),
});
// log in only if check.ok and the body has ok: true for this user"""
}
