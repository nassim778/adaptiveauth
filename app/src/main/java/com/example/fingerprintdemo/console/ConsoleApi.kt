package com.example.fingerprintdemo.console

import org.json.JSONArray
import org.json.JSONObject

/**
 * The developer API (POST /functions/v1/developer), the same one the web console uses.
 * Every call carries the developer's Supabase access token. Blocking: call from Dispatchers.IO.
 */
class ConsoleApi(private val accessToken: () -> String) {
    data class AppList(val apps: List<TenantApp>, val limit: Int)
    data class Created(val app: TenantApp, val secretKey: String)

    fun listApps(): AppList {
        val res = call("list_apps")
        return AppList(parseApps(res.optJSONArray("apps")), res.optInt("limit", 5))
    }

    fun createApp(name: String, origins: List<String>, radiusKm: Double): Created {
        val res = call("create_app") {
            put("name", name)
            put("allowed_origins", JSONArray(origins))
            put("location_radius_km", radiusKm)
        }
        val app = res.getJSONObject("app")
        return Created(parseApp(app), app.getString("secret_key"))
    }

    /** Only the non-null arguments are changed. passkeyRpId = "" clears the passkey domain. */
    fun updateApp(
        appId: String,
        name: String? = null,
        origins: List<String>? = null,
        radiusKm: Double? = null,
        passkeyRpId: String? = null,
    ): TenantApp {
        val res = call("update_app") {
            put("app_id", appId)
            name?.let { put("name", it) }
            origins?.let { put("allowed_origins", JSONArray(it)) }
            radiusKm?.let { put("location_radius_km", it) }
            passkeyRpId?.let { put("passkey_rp_id", if (it.isBlank()) JSONObject.NULL else it) }
        }
        return parseApp(res.getJSONObject("app"))
    }

    fun rotateSecret(appId: String): String = call("rotate_secret") { put("app_id", appId) }.getString("secret_key")

    fun deleteApp(appId: String) {
        call("delete_app") { put("app_id", appId) }
    }

    fun activity(appId: String): Activity {
        val res = call("activity") { put("app_id", appId) }
        val sessions = res.optJSONArray("sessions").objects().map {
            UserSession(
                id = it.optString("id"),
                appUserId = it.optString("app_user_id"),
                status = it.optString("status"),
                method = it.optString("method").takeIf { m -> m.isNotBlank() && m != "null" },
                attempts = it.optInt("attempts"),
                createdAt = it.optString("created_at"),
            )
        }
        val events = res.optJSONArray("logs").objects().map {
            AuditEvent(
                event = it.optString("event"),
                metadata = it.optJSONObject("metadata")?.takeIf { m -> m.length() > 0 }?.toString(2).orEmpty(),
                createdAt = it.optString("created_at"),
            )
        }
        return Activity(sessions, events)
    }

    private fun call(action: String, params: JSONObject.() -> Unit = {}): JSONObject {
        val body = JSONObject().put("action", action).apply(params)
        return JsonHttp.post(
            "${Backend.FUNCTIONS_URL}/developer",
            body,
            mapOf("Authorization" to "Bearer ${accessToken()}"),
        )
    }

    private fun parseApps(arr: JSONArray?) = arr.objects().map(::parseApp)

    private fun parseApp(row: JSONObject): TenantApp {
        val origins = row.optJSONArray("allowed_origins")
        return TenantApp(
            id = row.optString("id"),
            name = row.optString("name"),
            publicKey = row.optString("public_key"),
            allowedOrigins = (0 until (origins?.length() ?: 0)).map { origins!!.getString(it) },
            locationRadiusKm = row.optDouble("location_radius_km", 50.0),
            createdAt = row.optString("created_at"),
            passkeyRpId = row.optString("passkey_rp_id").takeIf { it.isNotBlank() && it != "null" },
        )
    }

    private fun JSONArray?.objects(): List<JSONObject> =
        if (this == null) emptyList() else (0 until length()).map { getJSONObject(it) }
}
