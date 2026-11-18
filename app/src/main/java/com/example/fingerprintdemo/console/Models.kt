package com.example.fingerprintdemo.console

data class TenantApp(
    val id: String,
    val name: String,
    val publicKey: String,
    val allowedOrigins: List<String>,
    val locationRadiusKm: Double,
    val createdAt: String,
    val passkeyRpId: String? = null,
) {
    val androidSignatures: List<String> get() = allowedOrigins.filter { it.startsWith(AndroidSignature.PREFIX) }
    val webOrigins: List<String> get() = allowedOrigins.filterNot { it.startsWith(AndroidSignature.PREFIX) }
}

/** One AdaptiveAuth sign-in attempt for an end user of the developer's app. */
data class UserSession(
    val id: String,
    val appUserId: String,
    val status: String,
    val method: String?,
    val attempts: Int,
    val createdAt: String,
)

data class AuditEvent(
    val event: String,
    val metadata: String,
    val createdAt: String,
)

data class Activity(val sessions: List<UserSession>, val events: List<AuditEvent>)

/** Shown once, right after creating an app or rotating its secret. */
data class SecretReveal(val title: String, val secretKey: String, val publicKey: String? = null)
