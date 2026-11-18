package com.example.fingerprintdemo

import com.example.fingerprintdemo.console.AndroidSignature
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class AndroidSignatureTest {
    // The ISG portal's debug certificate (from isg-portal/backend/wrangler.toml)
    private val fingerprint = "07:BD:C5:C3:26:7A:3A:93:07:B8:F6:63:F6:1A:41:BD:6A:DF:59:F5:D3:1E:8E:2E:3E:84:CC:9D:01:79:38:3C"

    private fun expectedOrigin(): String {
        val bytes = ByteArray(32) { i -> fingerprint.split(":")[i].toInt(16).toByte() }
        return AndroidSignature.PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    @Test
    fun fingerprintBecomesOrigin() {
        assertEquals(expectedOrigin(), AndroidSignature.toOrigin(fingerprint).getOrThrow())
    }

    @Test
    fun acceptsLabelLowercaseAndNoColons() {
        val bare = "SHA256: " + fingerprint.replace(":", "").lowercase()
        assertEquals(expectedOrigin(), AndroidSignature.toOrigin(bare).getOrThrow())
    }

    @Test
    fun existingOriginPassesThrough() {
        assertEquals(expectedOrigin(), AndroidSignature.toOrigin("  ${expectedOrigin()} ").getOrThrow())
    }

    @Test
    fun rejectsSha1AndJunk() {
        val sha1 = "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD"
        assertTrue(AndroidSignature.toOrigin(sha1).isFailure)
        assertTrue(AndroidSignature.toOrigin("hello").isFailure)
        assertTrue(AndroidSignature.toOrigin("android:apk-key-hash:short").isFailure)
    }

    @Test
    fun originRoundTripsToFingerprint() {
        assertEquals(fingerprint, AndroidSignature.toFingerprint(expectedOrigin()))
        assertNull(AndroidSignature.toFingerprint("https://example.com"))
    }

    @Test
    fun assetLinksListsFingerprints() {
        val json = AndroidSignature.assetLinks("tn.isg.portal", listOf(expectedOrigin(), "https://example.com"))
        val parsed = org.json.JSONArray(json) // throws if not valid JSON
        assertEquals(1, parsed.length())
        assertTrue(json.contains("\"$fingerprint\""))
        assertTrue(json.contains("\"tn.isg.portal\""))
    }
}
