package org.voiseva.prototype

import android.webkit.WebView
import android.os.SystemClock
import android.view.MotionEvent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.time.LocalDate
import kotlin.coroutines.resume

internal data class StationChoice(val route: JSONObject, val field: String)
internal data class AgentOutcome(val message: String, val needsReply: Boolean = false, val station: StationChoice? = null)

internal fun plannerEndpoint(raw: String): String? {
    val base = runCatching { URI(raw.trim().trimEnd('/')) }.getOrNull() ?: return null
    if (base.host.isNullOrBlank() || base.userInfo != null || base.fragment != null || base.query != null) return null
    if (base.scheme != "https" && !(base.scheme == "http" && base.host == "127.0.0.1")) return null
    return "$base/v1/plan"
}

internal const val localEndpoint = "local"

internal fun retrySeconds(header: String?): Long {
    val seconds = header?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() && it > 0 } ?: return 30
    return kotlin.math.ceil(seconds).toLong().coerceIn(1, 86400)
}

internal class ModelBrowserAgent(
    private val script: String,
) {
    private suspend fun requestPlan(
        endpoint: String, input: JSONObject,
        report: (String) -> Unit,
    ): JSONObject {
        if (endpoint == localEndpoint) throw PlannerFailure("I couldn't finish this step locally. Continue on the page.")
        return try {
            withContext(Dispatchers.IO) { plan(endpoint, input) }
        } catch (limited: RateLimited) {
            val message = "Online assistance is busy. Try again in ${limited.seconds} seconds."
            report(message)
            throw PlannerFailure(message)
        }
    }

    suspend fun interpret(endpoint: String, goal: String): Map<String, String> {
        val input = JSONObject().put("service", "home").put("goal", goal)
            .put("today", LocalDate.now().toString())
        val result = requestPlan(endpoint, input, {})
        return result.keys().asSequence().associateWith { result.optString(it) }
    }

    suspend fun run(
        view: WebView,
        goal: String,
        endpoint: String,
        local: Map<String, String>? = null,
        station: StationChoice? = null,
        stationCode: String? = null,
        ready: () -> Boolean,
        report: (String) -> Unit,
    ): AgentOutcome {
        val history = mutableListOf<JSONObject>()
        val attempted = mutableSetOf<List<String>>()
        var itinerary: JSONObject? = if (station != null && stationCode != null)
            JSONObject(station.route.toString()).put(station.field, stationCode) else null
        var side = "from"
        var checkedService = itinerary != null
        var lastChoice = ""
        repeat(18) { index ->
            report("${index + 1} · Reading the page…")
            var snapshot = waitForPage(view, ready)
                ?: return AgentOutcome("The page did not become ready. Check the browser and try again.")
            // Some mobile sites hydrate their tiles after WebView reports page completion.
            if (index == 0 && local != null) {
                val deadline = SystemClock.elapsedRealtime() + 4500
                while (snapshot.optString("state") == "ready" &&
                    snapshot.optJSONObject("page")?.let(::detectService) == null &&
                    SystemClock.elapsedRealtime() < deadline) {
                    delay(350)
                    snapshot = waitForPage(view, ready) ?: return AgentOutcome("The booking page didn’t finish loading.")
                }
            }
            if (snapshot.optString("state") == "private") return AgentOutcome(snapshot.optString("message"))
            val page = snapshot.optJSONObject("page") ?: return AgentOutcome("I couldn’t read this page.")
            val fingerprint = snapshot.optString("fingerprint")
            val action = try {
                val service = detectService(page)
                if (!checkedService && service != null && (local == null || local["service"] == service)) {
                    checkedService = true
                    val input = JSONObject().put("service", service).put("goal", goal).put("today", LocalDate.now().toString())
                    val route = if (local != null && local["service"] == service) JSONObject(local)
                        else requestPlan(endpoint, input, report)
                    if (service == "flight") {
                        for (field in listOf("origin", "destination")) {
                            val name = route.optString(field)
                            val airport = airports.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }
                            if (airport != null) route.put(field, airport.value)
                        }
                    }
                    val question = route.optString("question")
                    if (question.replace('’', '\'') == "I can't help with that.") return AgentOutcome(question)
                    if (question.isNotBlank()) return AgentOutcome(question, needsReply = true)
                    if (validRoute(route, service)) itinerary = route.put("service", service)
                }
                val step = itinerary?.let { route ->
                    evaluate(view, JSONObject().put("action", "serviceStep").put("route", route)
                        .put("side", side).put("today", LocalDate.now().toString()).put("last", lastChoice))
                }
                step ?: run {
                    val request = JSONObject().put("goal", goal).put("page", compactPage(page))
                        .put("today", LocalDate.now().toString()).put("history", JSONArray(history.takeLast(4)))
                    requestPlan(endpoint, request, report)
                }
            } catch (error: PlannerFailure) {
                return AgentOutcome(error.message ?: "The planner could not respond.")
            }
            val type = action.optString("action")
            val message = action.optString("message")
            when (type) {
                "ask" -> {
                    val field = action.optString("stationField")
                    val choice = itinerary?.takeIf { it.optString("service") == "train" && field in listOf("origin", "destination") }
                        ?.let { StationChoice(it, field) }
                    return AgentOutcome(message.ifBlank { "What else should I know?" }, needsReply = true, station = choice)
                }
                "done" -> return AgentOutcome(message.ifBlank { "The agent stopped on this page." })
                "click", "fill", "select", "scroll" -> Unit
                else -> return AgentOutcome("The model returned an unsupported browser action.")
            }
            val signature = listOf(fingerprint, type, action.optString("target"), action.optString("value"))
            if (signature in attempted) return AgentOutcome("This control didn’t move the task forward. Check the page and try a different instruction.")
            report(message.ifBlank { "Working on the page…" })
            if (!ready()) {
                delay(300)
                return@repeat
            }
            val result = evaluate(view, action.put("fingerprint", fingerprint))
                ?: return AgentOutcome("I lost contact with the page. Check it before trying again.")
            when (result.optString("state")) {
                "stale" -> Unit
                "actions", "tap" -> {
                    if (result.optString("state") == "tap" && !tapSearch(view, result)) {
                        return AgentOutcome("The search control moved. Please check the page.")
                    }
                    attempted.add(signature)
                    val target = page.optJSONArray("controls")?.let { controls ->
                        (0 until controls.length()).mapNotNull(controls::optJSONObject)
                            .firstOrNull { it.optString("id") == action.optString("target") }?.optString("label")
                    }.orEmpty()
                    lastChoice = action.optString("value").ifBlank { target }
                    if (target == "To") side = "to"
                    if (target == "From") side = "from"
                    if (target.matches(Regex("(?i)search (flights|trains|buses)"))) {
                        var changed = false
                        val initialUrl = view.url
                        val irctcSearch = page.optString("host").removePrefix("www.") in
                            setOf("air.irctc.co.in", "bus.irctc.co.in")
                        withTimeoutOrNull(if (irctcSearch) 35_000L else 15_000L) {
                            while (!changed) {
                                delay(450)
                                val current = waitForPage(view, ready)?.optJSONObject("page") ?: continue
                                val text = current.optString("text")
                                if (irctcSearch) {
                                    changed = current.optBoolean("hasTravelResults")
                                    continue
                                }
                                changed = text.length > 80 && text != page.optString("text") &&
                                    (view.url != initialUrl || current.optString("title") != page.optString("title") ||
                                        detectService(current) == null && Regex("(?i)results|available|no (flights|buses|trains)").containsMatchIn(text))
                            }
                        }
                        if (!changed) return AgentOutcome("I couldn't verify search results. Check the form before retrying.")
                        if (itinerary != null) return AgentOutcome("Search complete. Review the available options on the page.")
                    }
                    history.add(JSONObject().put("action", type).put("control", target)
                        .put("value", action.optString("value")).put("outcome", result.optString("message")))
                }
                else -> return AgentOutcome(result.optString("message", "I couldn’t use this control safely."))
            }
            delay(if (itinerary != null) 1100 else 650)
        }
        return AgentOutcome("The task reached its action limit. Check the current page before continuing.")
    }

    private fun tapSearch(view: WebView, result: JSONObject): Boolean {
        val x = result.optDouble("x").toFloat() * view.width
        val y = result.optDouble("y").toFloat() * view.height
        if (x !in 0f..view.width.toFloat() || y !in 0f..view.height.toFloat()) return false
        val now = SystemClock.uptimeMillis()
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
            val event = MotionEvent.obtain(now, SystemClock.uptimeMillis(), action, x, y, 0)
            try {
                if (!view.onTouchEvent(event)) return false
            } finally {
                event.recycle()
            }
        }
        return true
    }

    private suspend fun waitForPage(view: WebView, ready: () -> Boolean): JSONObject? =
        withTimeoutOrNull(9_000) {
            var result: JSONObject? = null
            while (result == null || result.optString("state") == "stale") {
                if (ready()) result = evaluate(view, JSONObject().put("action", "inspect"))
                if (result == null || result.optString("state") == "stale") delay(250)
            }
            result
        }

    private suspend fun evaluate(view: WebView, request: JSONObject): JSONObject? {
        val url = view.url ?: return null
        request.put("page", url)
        val output = withTimeoutOrNull(2_500) {
            suspendCancellableCoroutine { continuation ->
                view.evaluateJavascript("$script($request)") { result ->
                    if (continuation.isActive) continuation.resume(result)
                }
            }
        }
        return output?.let { runCatching { JSONObject(it) }.getOrNull() }
    }

    private fun compactPage(page: JSONObject): JSONObject {
        val controls = page.getJSONArray("controls")
        val compact = JSONArray()
        for (index in 0 until controls.length()) {
            val item = controls.getJSONObject(index)
            if (!item.optBoolean("onScreen") && index >= 32 && !item.has("purpose")) continue
            compact.put(item)
        }
        return page.put("controls", compact).put("text", page.optString("text").take(900))
    }

    private fun detectService(page: JSONObject): String? {
        val controls = page.optJSONArray("controls") ?: return null
        val items = (0 until controls.length()).mapNotNull(controls::optJSONObject)
        val labels = items.map { it.optString("label").lowercase() }
        return when {
            "search flights" in labels && items.any { it.optString("purpose") == "Origin" } -> "flight"
            "search buses" in labels -> "bus"
            "search trains" in labels || labels.any { it.startsWith("enter from station") } -> "train"
            "aiims" in labels && "state" in labels -> "hospital"
            else -> null
        }
    }

    private fun validRoute(route: JSONObject, service: String): Boolean {
        if (service == "hospital") return route.optString("hospital").isNotBlank()
        val code = if (service == "flight") Regex("[A-Z]{3}") else Regex("[A-Za-z .'-]{2,60}")
        val origin = route.optString("origin")
        val destination = route.optString("destination")
        val date = runCatching { LocalDate.parse(route.optString("date")) }.getOrNull() ?: return false
        return origin.matches(code) && destination.matches(code) && origin != destination && !date.isBefore(LocalDate.now())
    }

    private var session: String? = null

    private fun plan(endpoint: String, request: JSONObject): JSONObject {
        repeat(2) {
            val token = session ?: post(endpoint.removeSuffix("/plan") + "/session", null, JSONObject())
                .optString("token").takeIf { it.isNotBlank() }?.also { session = it }
                ?: throw PlannerFailure("Couldn't start online assistance.")
            try {
                return post(endpoint, token, request)
            } catch (_: SessionExpired) {
                session = null
            }
        }
        throw PlannerFailure("Couldn't renew online assistance. Try again.")
    }

    private class SessionExpired : Exception()

    private fun post(endpoint: String, token: String?, payload: JSONObject): JSONObject {
        val connection = URI(endpoint).toURL().openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 5_000
            connection.readTimeout = if (token == null) 90_000 else 35_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            if (connection.responseCode == 401 && token != null) throw SessionExpired()
            val successful = connection.responseCode in 200..299
            if (connection.responseCode == 429) throw RateLimited(retrySeconds(connection.getHeaderField("Retry-After")))
            val stream = if (successful) connection.inputStream else connection.errorStream
            val result = stream?.bufferedReader()?.use {
                val buffer = CharArray(8192)
                val content = StringBuilder()
                while (content.length < 131_072) {
                    val count = it.read(buffer)
                    if (count < 0) break
                    content.append(buffer, 0, count)
                }
                runCatching { JSONObject(content.toString()) }.getOrNull()
            }
            if (!successful) throw PlannerFailure(result?.optString("error")?.take(400)
                ?.takeIf(String::isNotBlank) ?: "The planner relay returned an error.")
            return result ?: throw PlannerFailure("The planner relay returned an invalid response.")
        } catch (error: java.io.IOException) {
            throw PlannerFailure("Couldn’t reach online assistance. Check your internet connection and try again.")
        } finally {
            connection.disconnect()
        }
    }

    class PlannerFailure(message: String) : Exception(message)
    private class RateLimited(val seconds: Long) : Exception()
}
