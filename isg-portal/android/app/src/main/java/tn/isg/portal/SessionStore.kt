package tn.isg.portal

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keeps the student signed in across app restarts (the backend session lasts 8 hours).
 * The session token is encrypted with an AES-GCM key that never leaves the Android Keystore;
 * backups are disabled in the manifest, so it can't be copied to another phone.
 */
class SessionStore(context: Context) {
    private val prefs = context.getSharedPreferences("portal_session", Context.MODE_PRIVATE)

    fun save(session: String) {
        prefs.edit().putString(KEY, encrypt(session)).apply()
    }

    fun load(): String? {
        val blob = prefs.getString(KEY, null) ?: return null
        return runCatching { decrypt(blob) }.getOrElse {
            clear() // key gone (e.g. screen lock removed): sign in again
            null
        }
    }

    fun clear() {
        prefs.edit().remove(KEY).apply()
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
        const val ALIAS = "isg_portal_session"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val KEY = "session"
    }
}
