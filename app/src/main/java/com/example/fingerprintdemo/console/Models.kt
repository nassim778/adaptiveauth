package com.example.fingerprintdemo.console

data class TenantApp(
    val id: String,
    val name: String,
    val publicKey: String,
    val allowedOrigins: List<String>,
    val locationRadiusKm: Double,
    val createdAt: String,
    val secretKey: String? = null,
    val packageName: String? = null,
)

data class AuthSession(
    val id: String,
    val appUserId: String,
    val status: String,
    val method: String,
    val attempts: Int,
    val createdAt: String,
)

data class AuditEvent(
    val event: String,
    val metadata: String,
    val createdAt: String,
)

data class HealthStatus(
    val ok: Boolean,
    val platform: String,
)
