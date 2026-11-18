package com.example.fingerprintdemo.console

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** A signed-in developer (Supabase Auth). The access token lives only in memory. */
data class DevSession(
    val email: String,
    val accessToken: String,
    val refreshToken: String,
    val expiresAtMs: Long,
) {
    val isFresh: Boolean get() = System.currentTimeMillis() < expiresAtMs - 60_000
}

/** Supabase Auth over REST (same accounts as the web console). Blocking: call from Dispatchers.IO. */
object DeveloperAuth {
    private val headers = mapOf("apikey" to Backend.PUBLISHABLE_KEY)
    private const val AUTH = "${Backend.SUPABASE_URL}/auth/v1"

    fun signIn(email: String, password: String): DevSession = parse(
        JsonHttp.post("$AUTH/token?grant_type=password", JSONObject().put("email", email).put("password", password), headers),
        fallbackEmail = email,
    )

    fun refresh(refreshToken: String, email: String): DevSession = parse(
        JsonHttp.post("$AUTH/token?grant_type=refresh_token", JSONObject().put("refresh_token", refreshToken), headers),
        fallbackEmail = email,
    )

    /** Returns true when the account still needs its email confirmed (no session yet). */
    fun signUp(email: String, password: String): Boolean {
        val res = JsonHttp.post("$AUTH/signup", JSONObject().put("email", email).put("password", password), headers)
        return !res.has("access_token")
    }

    fun sendPasswordReset(email: String) {
        JsonHttp.post("$AUTH/recover", JSONObject().put("email", email), headers)
    }

    /** Revokes the refresh token on the server. Best effort: local sign-out happens regardless. */
    fun signOut(accessToken: String) {
        runCatching { JsonHttp.post("$AUTH/logout", JSONObject(), headers + ("Authorization" to "Bearer $accessToken")) }
    }

    private fun parse(json: JSONObject, fallbackEmail: String): DevSession {
        val access = json.optString("access_token")
        val refresh = json.optString("refresh_token")
        if (access.isBlank() || refresh.isBlank()) throw ApiError(400, "Sign-in failed. Please try again.")
        val email = json.optJSONObject("user")?.optString("email")?.takeIf { it.isNotBlank() } ?: fallbackEmail
        val expiresIn = json.optLong("expires_in", 3600)
        return DevSession(email, access, refresh, System.currentTimeMillis() + expiresIn * 1000)
    }
}

/**
 * Keeps the developer signed in across restarts. The refresh token is encrypted with an
 * AES-GCM key that never leaves the Android Keystore; app data backup is disabled in the manifest.
 */
class SessionStore(context: Context) {
    data class Saved(val email: String, val refreshToken: String)

    private val prefs = context.getSharedPreferences("adaptiveauth_session", Context.MODE_PRIVATE)

    fun save(session: DevSession) {
        prefs.edit()
            .putString(KEY_EMAIL, session.email)
            .putString(KEY_TOKEN, encrypt(session.refreshToken))
            .apply()
    }

    fun load(): Saved? {
        val email = prefs.getString(KEY_EMAIL, null) ?: return null
        val blob = prefs.getString(KEY_TOKEN, null) ?: return null
        val token = runCatching { decrypt(blob) }.getOrNull()
        if (token == null) {
            clear() // key was reset (e.g. screen lock removed): sign in again
            return null
        }
        return Saved(email, token)
    }

    fun clear() {
        prefs.edit().clear().apply()
    }

    private fun key(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key()) }
        val ct = cipher.doFinal(plain.toByteArray())
        return b64(cipher.iv) + ":" + b64(ct)
    }

    private fun decrypt(blob: String): String {
        val (iv, ct) = blob.split(":").let { it[0] to it[1] }
        val cipher = Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, unb64(iv)))
        }
        return String(cipher.doFinal(unb64(ct)))
    }

    private fun b64(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)
    private fun unb64(text: String) = Base64.decode(text, Base64.NO_WRAP)

    private companion object {
        const val ALIAS = "adaptiveauth_console_session"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val KEY_EMAIL = "email"
        const val KEY_TOKEN = "refresh_token"
    }
}
