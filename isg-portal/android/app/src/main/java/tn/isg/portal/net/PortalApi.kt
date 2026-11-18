package tn.isg.portal.net

import org.json.JSONObject
import tn.isg.portal.BuildConfig

data class Student(val id: String, val name: String, val program: String, val year: String)
data class Grade(val course: String, val coefficient: Int, val grade: Double)
data class Lesson(val day: String, val time: String, val course: String, val room: String)
data class Announcement(val date: String, val title: String, val body: String)
data class PortalData(
    val student: Student,
    val grades: List<Grade>,
    val average: Double?,
    val timetable: List<Lesson>,
    val announcements: List<Announcement>,
)

/** What the portal backend decided after the password check. */
sealed interface LoginResult {
    data class LoggedIn(val session: String, val student: Student, val distanceKm: Double?) : LoginResult
    data class SecondFactor(
        val enroll: Boolean,
        val sessionId: String,
        val pending: String,
        val distanceKm: Double?,
        /** For step-up: the factor the student set up ("face" = fingerprint/face passkey, or "drawing"). */
        val method: String,
    ) : LoginResult
}

/** Client for the app's own backend (Cloudflare Worker). The secret key lives there, never here. */
object PortalApi {
    private val base = BuildConfig.PORTAL_API_URL

    suspend fun login(studentId: String, password: String, location: GeoPoint?): LoginResult {
        val body = JSONObject().put("studentId", studentId).put("password", password)
        location?.let { body.put("location", JSONObject().put("lat", it.lat).put("lng", it.lng)) }
        return parseDecision(Http.request("POST", "$base/api/login", body))
    }

    /** Creates the account; the backend then asks AdaptiveAuth, which requires setting up a second factor. */
    suspend fun signup(studentId: String, name: String, email: String, password: String): LoginResult {
        val body = JSONObject().put("studentId", studentId).put("name", name).put("email", email).put("password", password)
        return parseDecision(Http.request("POST", "$base/api/signup", body))
    }

    private fun parseDecision(res: JSONObject): LoginResult {
        val distance = if (res.isNull("distanceKm")) null else res.optDouble("distanceKm")
        return when (res.getString("status")) {
            "ok" -> LoginResult.LoggedIn(res.getString("session"), parseStudent(res.getJSONObject("student")), distance)
            "enroll", "verify" -> LoginResult.SecondFactor(
                enroll = res.getString("status") == "enroll",
                sessionId = res.getString("sessionId"),
                pending = res.getString("pending"),
                distanceKm = distance,
                method = res.optString("method", "drawing"),
            )
            else -> throw ApiException(500, "Unexpected server response", res)
        }
    }

    /** Hands the AdaptiveAuth token to the backend, which verifies it and opens the portal session. */
    suspend fun completeLogin(pending: String, token: String): Pair<String, Student> {
        val res = Http.request("POST", "$base/api/login/complete", JSONObject().put("pending", pending).put("token", token))
        return res.getString("session") to parseStudent(res.getJSONObject("student"))
    }

    suspend fun portal(session: String): PortalData {
        val res = Http.request("GET", "$base/api/portal", headers = mapOf("Authorization" to "Bearer $session"))
        val grades = res.getJSONArray("grades").let { arr ->
            (0 until arr.length()).map { i ->
                arr.getJSONObject(i).let { Grade(it.getString("course"), it.getInt("coefficient"), it.getDouble("grade")) }
            }
        }
        val lessons = res.getJSONArray("timetable").let { arr ->
            (0 until arr.length()).map { i ->
                arr.getJSONObject(i).let { Lesson(it.getString("day"), it.getString("time"), it.getString("course"), it.getString("room")) }
            }
        }
        val news = res.getJSONArray("announcements").let { arr ->
            (0 until arr.length()).map { i ->
                arr.getJSONObject(i).let { Announcement(it.getString("date"), it.getString("title"), it.getString("body")) }
            }
        }
        return PortalData(
            student = parseStudent(res.getJSONObject("student")),
            grades = grades,
            average = if (res.isNull("average")) null else res.getDouble("average"),
            timetable = lessons,
            announcements = news,
        )
    }

    private fun parseStudent(o: JSONObject) =
        Student(o.getString("id"), o.getString("name"), o.getString("program"), o.getString("year"))
}
