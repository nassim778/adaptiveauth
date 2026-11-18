package tn.isg.portal.net

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** An HTTP error with the server's message (from a JSON `error` field when present). */
class ApiException(val status: Int, message: String, val body: JSONObject?) : Exception(message)

/** Minimal JSON-over-HTTPS client built on HttpURLConnection (no extra dependencies). */
object Http {
    suspend fun request(
        method: String,
        url: String,
        body: JSONObject? = null,
        headers: Map<String, String> = emptyMap(),
    ): JSONObject = withContext(Dispatchers.IO) {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15_000
            readTimeout = 20_000
            setRequestProperty("Accept", "application/json")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrNull()
            if (status !in 200..299) {
                val message = json?.optString("error")?.takeIf { it.isNotBlank() } ?: "Request failed (HTTP $status)"
                throw ApiException(status, message, json)
            }
            json ?: JSONObject()
        } catch (e: IOException) {
            throw ApiException(0, "No connection. Check your internet and try again.", null)
        } finally {
            conn.disconnect()
        }
    }
}
