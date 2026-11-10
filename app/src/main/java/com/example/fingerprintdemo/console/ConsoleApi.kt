package com.example.fingerprintdemo.console

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ConsoleApi(private val origin: String) {
    fun health(): HealthStatus {
        val json = JSONObject(get("/v1/health"))
        return HealthStatus(
            ok = json.optBoolean("ok", false),
            platform = json.optString("platform", "android"),
        )
    }

    fun listApps(): List<TenantApp> {
        val json = JSONObject(get("/v1/apps"))
        val arr = json.optJSONArray("apps") ?: JSONArray()
        return (0 until arr.length()).map { i -> parseApp(arr.getJSONObject(i)) }
    }

    fun createApp(name: String, packageName: String, radiusKm: Double): TenantApp {
        val body = JSONObject()
            .put("name", name)
            .put("package_name", packageName)
            .put("allowed_origins", JSONArray().put(packageName))
            .put("location_radius_km", radiusKm)
            .put("platform", "android")
        val json = JSONObject(post("/v1/apps", body.toString()))
        if (!json.optBoolean("success", false)) {
            throw IllegalStateException(json.optString("error", "Create failed"))
        }
        return parseApp(json.getJSONObject("app"))
    }

    fun listSessions(appId: String?): List<AuthSession> {
        val path = if (appId.isNullOrBlank()) "/v1/sessions" else "/v1/sessions?app_id=$appId"
        val json = JSONObject(get(path))
        val arr = json.optJSONArray("sessions") ?: JSONArray()
        return (0 until arr.length()).map { i ->
            val row = arr.getJSONObject(i)
            AuthSession(
                id = row.optString("id"),
                appUserId = row.optString("app_user_id"),
                status = row.optString("status"),
                method = row.optString("method", "pending"),
                attempts = row.optInt("attempts"),
                createdAt = row.optString("created_at"),
            )
        }
    }

    fun listAudit(appId: String?): List<AuditEvent> {
        val path = if (appId.isNullOrBlank()) "/v1/audit-log" else "/v1/audit-log?app_id=$appId"
        val json = JSONObject(get(path))
        val arr = json.optJSONArray("logs") ?: JSONArray()
        return (0 until arr.length()).map { i ->
            val row = arr.getJSONObject(i)
            AuditEvent(
                event = row.optString("event"),
                metadata = row.opt("metadata")?.toString() ?: "{}",
                createdAt = row.optString("created_at"),
            )
        }
    }

    private fun parseApp(row: JSONObject): TenantApp {
        val originsJson = row.optJSONArray("allowed_origins") ?: JSONArray()
        val origins = (0 until originsJson.length()).map { originsJson.getString(it) }
        return TenantApp(
            id = row.optString("id"),
            name = row.optString("name"),
            publicKey = row.optString("public_key"),
            allowedOrigins = origins,
            locationRadiusKm = row.optDouble("location_radius_km", 50.0),
            createdAt = row.optString("created_at"),
            secretKey = row.optString("secret_key").ifBlank { null },
            packageName = row.optString("package_name").ifBlank { origins.firstOrNull() },
        )
    }

    private fun get(path: String): String = request("GET", path, null)

    private fun post(path: String, body: String): String = request("POST", path, body)

    private fun request(method: String, path: String, body: String?): String {
        val url = origin.trimEnd('/') + path
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = 10_000
        conn.readTimeout = 10_000
        conn.setRequestProperty("Accept", "application/json")
        if (body != null) {
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.outputStream.use { it.write(body.toByteArray()) }
        }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
        if (conn.responseCode !in 200..299) {
            throw IllegalStateException(text.ifBlank { "HTTP ${conn.responseCode}" })
        }
        return text
    }
}
