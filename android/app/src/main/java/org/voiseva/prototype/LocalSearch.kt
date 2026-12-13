package org.voiseva.prototype

import java.time.LocalDate
import java.time.Month
import java.time.format.TextStyle
import java.util.Locale

internal val airports = mapOf(
    "Delhi" to "DEL", "Mumbai" to "BOM", "Bengaluru" to "BLR", "Kolkata" to "CCU",
    "Chennai" to "MAA", "Hyderabad" to "HYD", "Jaipur" to "JAI", "Lucknow" to "LKO",
    "Pune" to "PNQ", "Ahmedabad" to "AMD", "Guwahati" to "GAU", "Patna" to "PAT",
    "Kochi" to "COK", "Dehradun" to "DED", "Chandigarh" to "IXC", "Srinagar" to "SXR",
    "Bhopal" to "BHO", "Nagpur" to "NAG", "Bhubaneswar" to "BBI", "Varanasi" to "VNS",
)

private fun place(raw: String, mode: String): String? {
    val name = raw.trim().lowercase()
    if (mode == "train") {
        Regex("""(.+?) \(([a-z]{2,5})\)""").matchEntire(name)?.let { return it.groupValues[2].uppercase() }
        if (name in listOf("mumbai central", "new delhi", "delhi junction", "howrah junction", "bandra terminus"))
            return name.split(" ").joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
        if (name in listOf("mmct", "ndls", "bct", "csmt", "hwh", "bdts", "nzm")) return name.uppercase()
    }
    if (mode == "flight" && name.uppercase() in airports.values) return name.uppercase()
    val city = if (name == "new delhi") "Delhi" else cities.find { name in it.aliases.split('|') }?.name ?: return null
    return if (mode == "flight") airports[city] else city
}

private fun travelDate(text: String, today: LocalDate): LocalDate? {
    when (text) {
        "today", "आज", "aaj" -> return today
        "tomorrow", "कल", "kal" -> return today.plusDays(1)
        "day after tomorrow", "the day after tomorrow", "in two days", "परसों" -> return today.plusDays(2)
    }
    val match = Regex("""(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)(?: (\d{4}))?""").matchEntire(text) ?: return null
    val month = Month.values().find { it.name.lowercase() == match.groupValues[2] ||
        it.getDisplayName(TextStyle.SHORT, Locale.ENGLISH).lowercase() == match.groupValues[2] } ?: return null
    val year = match.groupValues[3].toIntOrNull()
    val date = runCatching { LocalDate.of(year ?: today.year, month, match.groupValues[1].toInt()) }.getOrNull() ?: return null
    return when {
        date >= today -> date
        year == null && date.plusYears(1).dayOfMonth == date.dayOfMonth -> date.plusYears(1)
        else -> null
    }
}

internal const val dateQuestion = "What date would you like to travel?"

// Only accept complete, simple requests. Keep additional preferences for the planner.
internal fun localSearch(goal: String, today: LocalDate = LocalDate.now()): Map<String, String>? {
    val text = goal.trim().trimEnd('.', '?', '!').lowercase().replace(Regex("""\s+"""), " ")
    val hospital = Regex("""(?:show|find|book)(?: me)? (?:the |a )?([a-z ]+?) (?:calendar for a )?(new|follow[ -]?up) appointment at (aiims [a-z ]+ main hospital)""")
        .matchEntire(text)
    if (hospital != null) {
        val (department, visit, facility) = hospital.destructured
        return mapOf("service" to "hospital", "hospital" to facility, "department" to department,
            "centre" to "", "visit" to if (visit == "new") "new" else "followup")
    }
    val request = text.replace(Regex("""\birctc air(?: flights?)?\b"""), "flight")
        .replace(Regex("""\birctc (bus(?:es)?|flights?)\b"""), "$1")
    val trip = Regex("""(?:(?:please )?(?:find|book|show|search for|get|i want|i need)(?: me)? )?(?:a |an )?(flights?|trains?|bus(?:es)?)(?: tickets?)? (?:from )?(.+?) to (.+)""").matchEntire(request) ?: return null
    val mode = trip.groupValues[1].let { if (it.startsWith("bus")) "bus" else it.removeSuffix("s") }
    val from = place(trip.groupValues[2], mode) ?: return null
    val tail = trip.groupValues[3]
    if (place(tail, mode) != null) return mapOf("service" to mode, "question" to dateQuestion)
    for (index in tail.indices.filter { tail[it] == ' ' }) {
        val to = place(tail.take(index), mode) ?: continue
        val day = travelDate(tail.substring(index + 1).removePrefix("on ").removePrefix("for "), today) ?: continue
        if (from == to) return null
        return mapOf("service" to mode, "origin" to from, "destination" to to, "date" to day.toString())
    }
    return null
}
