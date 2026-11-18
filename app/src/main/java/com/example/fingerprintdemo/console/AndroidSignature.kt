package com.example.fingerprintdemo.console

/**
 * Converts between the two ways an Android app's signing certificate is written:
 *  - the SHA-256 fingerprint printed by `./gradlew signingReport` / keytool (colon-separated hex),
 *    which goes in /.well-known/assetlinks.json, and
 *  - the WebAuthn origin Android puts in passkey responses, `android:apk-key-hash:<base64url>`,
 *    which goes in the app's allowed origins.
 */
object AndroidSignature {
    const val PREFIX = "android:apk-key-hash:"
    private val ORIGIN = Regex("^android:apk-key-hash:[A-Za-z0-9_-]{43}$")
    private const val B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

    /** Accepts a fingerprint (with or without colons / "SHA256:" label) or an existing origin. */
    fun toOrigin(input: String): Result<String> {
        val text = input.trim()
        if (text.startsWith(PREFIX)) {
            return if (ORIGIN.matches(text)) Result.success(text)
            else Result.failure(IllegalArgumentException("That android:apk-key-hash value is not 43 base64url characters."))
        }
        val hex = text.removePrefix("SHA256:").removePrefix("SHA-256:").trim().replace(":", "").replace(" ", "")
        if (hex.length != 64 || !hex.all { it.isDigit() || it.lowercaseChar() in 'a'..'f' }) {
            return Result.failure(
                IllegalArgumentException("Paste the SHA-256 fingerprint: 32 pairs of hex digits, like 07:BD:C5:…:3C."),
            )
        }
        val bytes = ByteArray(32) { i -> hex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
        return Result.success(PREFIX + base64Url(bytes))
    }

    /** The colon-separated SHA-256 fingerprint for an android:apk-key-hash origin (for assetlinks.json). */
    fun toFingerprint(origin: String): String? {
        if (!ORIGIN.matches(origin)) return null
        val bytes = fromBase64Url(origin.removePrefix(PREFIX)) ?: return null
        return bytes.joinToString(":") { "%02X".format(it.toInt() and 0xFF) }
    }

    /** The /.well-known/assetlinks.json the passkey domain must serve for these signatures. */
    fun assetLinks(packageName: String, origins: List<String>): String {
        val fingerprints = origins.mapNotNull(::toFingerprint).joinToString(",\n") { "        \"$it\"" }
        return """
[
  {
    "relation": [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds"
    ],
    "target": {
      "namespace": "android_app",
      "package_name": "$packageName",
      "sha256_cert_fingerprints": [
$fingerprints
      ]
    }
  }
]
        """.trimIndent()
    }

    private fun base64Url(bytes: ByteArray): String {
        val out = StringBuilder()
        var i = 0
        while (i < bytes.size) {
            val b0 = bytes[i].toInt() and 0xFF
            val b1 = if (i + 1 < bytes.size) bytes[i + 1].toInt() and 0xFF else -1
            val b2 = if (i + 2 < bytes.size) bytes[i + 2].toInt() and 0xFF else -1
            out.append(B64URL[b0 shr 2])
            out.append(B64URL[((b0 and 3) shl 4) or ((if (b1 < 0) 0 else b1) shr 4)])
            if (b1 >= 0) out.append(B64URL[((b1 and 15) shl 2) or ((if (b2 < 0) 0 else b2) shr 6)])
            if (b2 >= 0) out.append(B64URL[b2 and 63])
            i += 3
        }
        return out.toString()
    }

    private fun fromBase64Url(text: String): ByteArray? {
        var buffer = 0
        var bits = 0
        val out = ArrayList<Byte>()
        for (c in text) {
            val v = B64URL.indexOf(c)
            if (v < 0) return null
            buffer = (buffer shl 6) or v
            bits += 6
            if (bits >= 8) {
                bits -= 8
                out.add(((buffer shr bits) and 0xFF).toByte())
            }
        }
        return out.toByteArray()
    }
}
