package com.example.fingerprintdemo.adaptiveauth

import java.net.HttpURLConnection
import java.net.URL

/**
 * Drop-in AdaptiveAuth Android client.
 *
 * 1. Copy API_URL and PUBLIC_KEY from the developer console.
 * 2. Emulator localhost is 10.0.2.2, not 127.0.0.1.
 * 3. Never put the secret key in this app — your backend calls create-session.
 */
object AdaptiveAuth {
    const val API_URL = "http://10.0.2.2:54321/functions/v1"
    const val PUBLIC_KEY = "pk_live_YOUR_KEY"
}

class AdaptiveAuthClient(
    private val apiUrl: String = AdaptiveAuth.API_URL,
    private val publicKey: String = AdaptiveAuth.PUBLIC_KEY,
) {
    fun enrollStart(sessionId: String, factor: String = "drawing"): String {
        val body = """{"sessionId":"$sessionId","factor":"$factor"}"""
        return post("/enroll-start", body)
    }

    fun enrollComplete(sessionId: String, factor: String, samplesJson: String): String {
        val body = """{"sessionId":"$sessionId","factor":"$factor","samples":$samplesJson}"""
        return post("/enroll-complete", body)
    }

    fun verifyStart(sessionId: String): String {
        val body = """{"sessionId":"$sessionId"}"""
        return post("/verify-start", body)
    }

    fun verifyComplete(sessionId: String, drawingJson: String, lat: Double, lng: Double): String {
        val body =
            """{"sessionId":"$sessionId","drawing":$drawingJson,"location":{"lat":$lat,"lng":$lng}}"""
        return post("/verify-complete", body)
    }

    private fun post(path: String, body: String): String {
        val conn = URL(apiUrl + path).openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Content-Type", "application/json")
        conn.setRequestProperty("x-public-key", publicKey)
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.doOutput = true
        conn.outputStream.use { it.write(body.toByteArray()) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        return stream.bufferedReader().use { it.readText() }
    }
}
