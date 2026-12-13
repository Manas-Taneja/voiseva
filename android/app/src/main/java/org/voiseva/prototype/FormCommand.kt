package org.voiseva.prototype

internal data class FormCommand(val action: String, val label: String, val value: String? = null) {
    fun asText(): String = if (value == null) "highlight $label" else "fill $label = $value"
}

private val englishHighlight = Regex("""^(?:please\s+)?(?:highlight|show)\s+(.+)$""", RegexOption.IGNORE_CASE)
private val typedFill = Regex("""^(?:please\s+)?fill\s+(.+?)\s*=\s*(.+)$""", RegexOption.IGNORE_CASE)
private val englishFill = Regex(
    """^(?:please\s+)?fill\s+(.+?)\s+(?:equals?|with)\s+(.+)$""",
    RegexOption.IGNORE_CASE,
)
private val hindiHighlight = Regex("""^(.+?)(?:\s+को)?\s+(?:दिखाओ|दिखाइए|हाइलाइट करो|हाइलाइट करें)$""")
private val hindiFill = Regex("""^(.+?)\s+में\s+(.+?)\s+(?:भरो|भरें|लिखो|लिखें)$""")

internal fun parseCommand(text: String, spoken: Boolean = false): FormCommand? {
    val command = text.trim().let { if (spoken) it.trimEnd('.', '।', '?', '!') else it }
    val fill = typedFill.matchEntire(command) ?: englishFill.matchEntire(command) ?: hindiFill.matchEntire(command)
    if (fill != null) {
        val label = fill.groupValues[1].trim()
        val value = fill.groupValues[2].trim()
        if (label.isNotEmpty() && value.isNotEmpty()) return FormCommand("fill", label, value)
    }
    val highlight = englishHighlight.matchEntire(command) ?: hindiHighlight.matchEntire(command)
    val label = highlight?.groupValues?.get(1)?.trim()
    return label?.takeIf(String::isNotEmpty)?.let { FormCommand("highlight", it) }
}
