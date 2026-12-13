package org.voiseva.prototype

import android.os.SystemClock
import android.webkit.WebView
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import kotlin.coroutines.resume

internal class BrowserAgent(private val script: String) {
    suspend fun run(
        view: WebView,
        steps: List<BrowserStep>,
        ready: () -> Boolean,
        report: (String) -> Unit,
    ): String {
        var lastSearch = ""
        var message = ""
        for ((index, step) in steps.withIndex()) {
            val description = when (step.action) {
                "search" -> "Finding the search box"
                "result" -> "Finding result ${step.result}"
                "click" -> "Finding “${step.target}”"
                else -> "Reading the page"
            }
            report("${index + 1}/${steps.size} · $description…")
            val request = JSONObject().put("action", step.action).put("target", step.target)
                .put("result", step.result).put("query", lastSearch).put("reveal", step.action == "search")
            var result = waitForStep(view, request, ready)
            if (result.optString("state") == "revealed") {
                report(result.optString("message"))
                if (waitForChange(view, result.optString("signature"), ready) == null) {
                    return "I opened the search control, but couldn’t verify that a search box appeared."
                }
                result = waitForStep(view, request.put("reveal", false), ready)
            }
            message = result.optString("message", "This step could not be completed.")
            when (result.optString("state")) {
                "read" -> continue
                "acted" -> {
                    if (step.action == "search") lastSearch = step.target
                    val page = waitForChange(view, result.optString("signature"), ready)
                    if (page == null && index < steps.lastIndex) {
                        return "$message I couldn’t verify that the page changed, so I paused."
                    }
                    if (page != null && index == steps.lastIndex) {
                        val title = page.optString("title")
                        if (title.isNotBlank()) message = "$message You’re on $title."
                    }
                }
                else -> return message
            }
        }
        return message
    }

    private suspend fun waitForStep(view: WebView, request: JSONObject, ready: () -> Boolean): JSONObject {
        val deadline = SystemClock.elapsedRealtime() + 5_000
        var result: JSONObject? = null
        do {
            if (ready()) {
                val observed = evaluate(view, request)
                    ?: return JSONObject().put("state", "stop")
                        .put("message", "I lost contact with the page during this step. Check the page before trying again.")
                result = observed
                if (observed.optString("state") != "retry") return observed
            }
            delay(200)
        } while (SystemClock.elapsedRealtime() < deadline)
        return result ?: JSONObject().put("state", "stop").put("message", "The page did not finish loading.")
    }

    private suspend fun waitForChange(view: WebView, before: String, ready: () -> Boolean): JSONObject? {
        val deadline = SystemClock.elapsedRealtime() + 7_000
        val request = JSONObject().put("action", "inspect")
        var previous: String? = null
        do {
            delay(250)
            if (!ready()) {
                previous = null
                continue
            }
            val page = evaluate(view, request) ?: continue
            val signature = page.optString("signature")
            if (signature.isNotEmpty() && signature != before && signature == previous) return page
            previous = signature
        } while (SystemClock.elapsedRealtime() < deadline)
        return null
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
}
