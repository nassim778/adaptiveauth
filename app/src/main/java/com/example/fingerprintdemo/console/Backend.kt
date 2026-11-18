package com.example.fingerprintdemo.console

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Where the console talks to: the hosted AdaptiveAuth project (same as the web console).
 * The publishable key is public by design: it only allows what RLS and the edge functions permit.
 */
object Backend {
    const val SUPABASE_URL = "https://yxjbamzijbpwtuxwplrl.supabase.co"
    const val PUBLISHABLE_KEY = "sb_publishable_CKUt4cMKuY-Jir7WKHYsxw_VZi87caK"
    const val FUNCTIONS_URL = "$SUPABASE_URL/functions/v1"
}

/** An HTTP error with a readable message. status = 0 means the request never reached the server. */
class ApiError(val status: Int, message: String) : Exception(message)

/** Minimal blocking JSON-over-HTTPS client. Call from Dispatchers.IO. */
object JsonHttp {
    fun post(url: String, body: JSONObject, headers: Map<String, String> = emptyMap()): JSONObject {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 20_000
            doOutput = true
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrNull()
            if (status !in 200..299) throw ApiError(status, errorMessage(json) ?: "Request failed (HTTP $status)")
            return json ?: JSONObject()
        } catch (e: IOException) {
            throw ApiError(0, "No connection. Check your internet and try again.")
        } finally {
            conn.disconnect()
        }
    }

    // AdaptiveAuth returns { error }, Supabase Auth returns { error_description } or { msg }
    private fun errorMessage(json: JSONObject?): String? {
        json ?: return null
        for (key in listOf("error_description", "msg", "message", "error")) {
            val value = json.opt(key)
            if (value is String && value.isNotBlank()) return value
        }
        return null
    }
}
