package org.voiseva.prototype

import android.webkit.WebView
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

internal data class AgentOutcome(val message: String, val needsReply: Boolean = false)

internal fun plannerEndpoint(raw: String): String? {
    val base = runCatching { URI(raw.trim().trimEnd('/')) }.getOrNull() ?: return null
    if (base.host.isNullOrBlank() || base.userInfo != null || base.fragment != null || base.query != null) return null
    if (base.scheme != "https" && !(base.scheme == "http" && base.host == "127.0.0.1")) return null
    return "$base/v1/plan"
}

internal const val groqEndpoint = "https://api.groq.com/openai/v1/chat/completions"

internal class ModelBrowserAgent(private val script: String, private val groqTemplate: String) {
    suspend fun run(
        view: WebView,
        goal: String,
        endpoint: String,
        credential: String,
        ready: () -> Boolean,
        report: (String) -> Unit,
    ): AgentOutcome {
        val history = mutableListOf<JSONObject>()
        val attempted = mutableSetOf<List<String>>()
        repeat(18) { index ->
            report("${index + 1} · Reading the page…")
            val snapshot = waitForPage(view, ready)
                ?: return AgentOutcome("The page did not become ready. Check the browser and try again.")
            if (snapshot.optString("state") == "private") return AgentOutcome(snapshot.optString("message"))
            val page = snapshot.optJSONObject("page") ?: return AgentOutcome("I couldn’t read this page.")
            val fingerprint = snapshot.optString("fingerprint")
            val request = JSONObject().put("goal", goal).put("page", page).put("today", LocalDate.now().toString())
                .put("history", JSONArray(history.takeLast(8)))
            val action = try {
                withContext(Dispatchers.IO) { plan(endpoint, credential, request) }
            } catch (error: PlannerFailure) {
                return AgentOutcome(error.message ?: "The planner could not respond.")
            }
            val type = action.optString("action")
            val message = action.optString("message")
            when (type) {
                "ask" -> return AgentOutcome(message.ifBlank { "What else should I know?" }, needsReply = true)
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
                "actions" -> {
                    attempted.add(signature)
                    val target = page.optJSONArray("controls")?.let { controls ->
                        (0 until controls.length()).mapNotNull(controls::optJSONObject)
                            .firstOrNull { it.optString("id") == action.optString("target") }?.optString("label")
                    }.orEmpty()
                    history.add(JSONObject().put("action", type).put("control", target)
                        .put("value", action.optString("value")).put("outcome", result.optString("message")))
                }
                else -> return AgentOutcome(result.optString("message", "I couldn’t use this control safely."))
            }
            delay(650)
        }
        return AgentOutcome("The task reached its action limit. Check the current page before continuing.")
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

    private fun plan(endpoint: String, token: String, request: JSONObject): JSONObject {
        val direct = endpoint == groqEndpoint
        val payload = if (direct) {
            JSONObject(groqTemplate).apply {
                getJSONArray("messages").put(JSONObject().put("role", "user").put("content", request.toString()))
            }
        } else request
        val connection = URI(endpoint).toURL().openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 5_000
            connection.readTimeout = 30_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            if (token.isNotBlank()) connection.setRequestProperty("Authorization", "Bearer $token")
            connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val successful = connection.responseCode in 200..299
            if (direct && !successful) throw PlannerFailure(when (connection.responseCode) {
                401, 403 -> "Groq rejected the key. Check it in AI planner."
                429 -> "Groq’s rate limit was reached. Try again shortly."
                413 -> "This page is too large for the current Groq request limit."
                else -> "Groq returned HTTP ${connection.responseCode}. Try again."
            })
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
            if (!direct) return result ?: throw PlannerFailure("The planner relay returned an invalid response.")
            val choice = result?.optJSONArray("choices")?.optJSONObject(0)
            if (choice?.optString("finish_reason") != "stop") throw PlannerFailure("Groq returned an incomplete action.")
            val content = choice.optJSONObject("message")?.optString("content").orEmpty()
            val action = runCatching { JSONObject(content) }.getOrNull()
                ?: throw PlannerFailure("Groq returned an invalid action.")
            return JSONObject().apply {
                for (field in listOf("action", "target", "value", "message")) {
                    val value = action.opt(field) as? String ?: throw PlannerFailure("Groq returned an invalid action.")
                    if (value.length > 800) throw PlannerFailure("Groq returned an oversized action.")
                    put(field, value)
                }
            }
        } catch (error: java.io.IOException) {
            if (direct) throw PlannerFailure("Couldn’t reach Groq. Check your internet connection and try again.")
            throw PlannerFailure("I couldn’t connect to the planner relay. Check the connection in AI planner settings.")
        } finally {
            connection.disconnect()
        }
    }

    private class PlannerFailure(message: String) : Exception(message)
}
