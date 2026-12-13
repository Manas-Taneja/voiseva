package org.voiseva.prototype

internal data class BrowserStep(val action: String, val target: String = "", val result: Int = 0)

private val splitSteps = Regex(
    """(?:\s*[,;]\s*|\s+(?:and\s+)?then\s+|\s+and\s+)(?=(?:open|click|tap|press|select|choose|search|find|read|describe)\b)|\s+(?:और फिर|फिर)\s+""",
    RegexOption.IGNORE_CASE,
)
private val searchStep = Regex("""^(?:search(?: the page)?(?: for)?|find(?: me)?|look up|look for)\s+(.+)$""", RegexOption.IGNORE_CASE)
private val clickStep = Regex("""^(?:open|click|tap|press|select|choose)(?:\s+on)?\s+(.+)$""", RegexOption.IGNORE_CASE)
private val ordinalResult = Regex("""^(?:(?:the\s+)?(first|second|third|[1-9])\s+(?:search\s+)?result|result\s+([1-9]))$""", RegexOption.IGNORE_CASE)
private val readStep = Regex("""^(?:read|describe|summarize)\s+(?:(?:this|the|current)\s+)?page$""", RegexOption.IGNORE_CASE)
private val hindiSearch = Regex("""^(.+?)\s+(?:खोजो|खोजें|ढूँढो|ढूंढो|सर्च करो|सर्च करें)$""")
private val hindiClick = Regex("""^(.+?)(?:\s+पर)?\s+(?:खोलो|खोलें|दबाओ|दबाएँ|क्लिक करो|क्लिक करें)$""")

internal fun parseBrowserGoal(text: String): List<BrowserStep>? {
    val goal = text.trim().trimEnd('.', '।', '!', '?').replaceFirst(Regex("^please\\s+", RegexOption.IGNORE_CASE), "")
    val clauses = goal.split(splitSteps)
    if (clauses.size !in 1..6) return null
    val steps = clauses.map { clause ->
        val instruction = clause.trim().trimEnd(',', '।')
        val query = (searchStep.matchEntire(instruction) ?: hindiSearch.matchEntire(instruction))?.groupValues?.get(1)
        val control = (clickStep.matchEntire(instruction) ?: hindiClick.matchEntire(instruction))?.groupValues?.get(1)
        when {
            query != null -> BrowserStep("search", cleanTarget(query))
            control != null -> clickTarget(cleanTarget(control))
            readStep.matches(instruction) || instruction == "पेज पढ़ो" || instruction == "पेज पढ़ें" -> BrowserStep("read")
            else -> return null
        }
    }
    if (steps.any { it.action in listOf("search", "click") && it.target.isBlank() }) return null
    if (steps.size == 1 && steps[0].action == "search" && goal.startsWith("find ", ignoreCase = true)) {
        return steps + BrowserStep("result", result = 1)
    }
    return steps
}

private fun cleanTarget(value: String): String = value.trim().trim('"', '“', '”').trim()

private fun clickTarget(value: String): BrowserStep {
    val ordinal = ordinalResult.matchEntire(value)
    val number = ordinal?.groupValues?.drop(1)?.firstOrNull { it.isNotEmpty() }?.lowercase()
    val slot = when (number) {
        "first" -> 1
        "second" -> 2
        "third" -> 3
        else -> number?.toIntOrNull() ?: 0
    }
    val hindiSlot = when (value) {
        "पहला नतीजा", "पहला परिणाम" -> 1
        "दूसरा नतीजा", "दूसरा परिणाम" -> 2
        "तीसरा नतीजा", "तीसरा परिणाम" -> 3
        else -> 0
    }
    return if (slot + hindiSlot > 0) BrowserStep("result", result = slot + hindiSlot)
    else BrowserStep("click", value)
}
