package org.voiseva.prototype

internal enum class Service(val title: String, val hindi: String, val provider: String, val url: String) {
    FLIGHT("Flights", "उड़ान", "IRCTC Air", "https://www.air.irctc.co.in/"),
    TRAIN("Trains", "ट्रेन", "IRCTC", "https://www.irctc.co.in/nget/train-search"),
    BUS("Buses", "बस", "IRCTC Bus", "https://www.bus.irctc.co.in/home"),
    HOSPITAL("Hospitals", "अस्पताल", "ORS", "https://ors.gov.in/orsportal/selectAppointment"),
}

internal data class City(val name: String, val lat: Float, val lon: Float, val aliases: String)

internal val cities = listOf(
    City("Delhi", 28.61f, 77.21f, "delhi|dilli|दिल्ली"),
    City("Mumbai", 19.08f, 72.88f, "mumbai|bombay|मुंबई|मुम्बई"),
    City("Bengaluru", 12.97f, 77.59f, "bengaluru|bangalore|बेंगलुरु|बैंगलोर"),
    City("Kolkata", 22.57f, 88.36f, "kolkata|calcutta|कोलकाता"),
    City("Chennai", 13.08f, 80.27f, "chennai|चेन्नई"),
    City("Hyderabad", 17.39f, 78.49f, "hyderabad|हैदराबाद"),
    City("Jaipur", 26.91f, 75.79f, "jaipur|जयपुर"),
    City("Lucknow", 26.85f, 80.95f, "lucknow|लखनऊ"),
    City("Pune", 18.52f, 73.86f, "pune|पुणे"),
    City("Ahmedabad", 23.02f, 72.57f, "ahmedabad|अहमदाबाद"),
    City("Guwahati", 26.14f, 91.74f, "guwahati|गुवाहाटी"),
    City("Patna", 25.59f, 85.14f, "patna|पटना"),
    City("Goa", 15.49f, 73.82f, "goa|गोवा"),
    City("Kochi", 9.93f, 76.27f, "kochi|cochin|कोच्चि"),
    City("Dehradun", 30.32f, 78.03f, "dehradun|देहरादून"),
    City("Chandigarh", 30.73f, 76.78f, "chandigarh|चंडीगढ़"),
    City("Srinagar", 34.08f, 74.8f, "srinagar|श्रीनगर"),
    City("Bhopal", 23.26f, 77.41f, "bhopal|भोपाल"),
    City("Nagpur", 21.15f, 79.09f, "nagpur|नागपुर"),
    City("Bhubaneswar", 20.3f, 85.82f, "bhubaneswar|भुवनेश्वर"),
    City("Varanasi", 25.32f, 82.97f, "varanasi|banaras|वाराणसी|बनारस"),
    City("Rishikesh", 30.09f, 78.27f, "rishikesh|ऋषिकेश"),
)

internal data class Journey(
    val service: Service,
    val goal: String = "",
    val provider: String = service.provider,
    val url: String = service.url,
    val points: List<City> = emptyList(),
)

internal fun stationAnswer(question: String, answer: String): String? {
    val code = answer.uppercase().replace(Regex("[ .-]"), "")
    return Regex(""" - ([A-Z]{2,5})(?=,|$)""").findAll(question)
        .map { it.groupValues[1] }.firstOrNull { it == code }
}

internal fun routeGoal(goal: String): Journey? {
    if (externalRequest(goal)) return null
    val query = goal.lowercase()
    fun has(pattern: String) = Regex("""(?<![\p{L}\p{M}])(?:$pattern)(?![\p{L}\p{M}])""").containsMatchIn(query)
    val service = when {
        has("hospital[s]?|doctor[s]?|appointment[s]?|aiims|opd|ors|practo|अस्पताल|एम्स|डॉक्टर|अपॉइंटमेंट|दिखाना|इलाज") -> Service.HOSPITAL
        has("irctc ?air|आईआरसीटीसी एयर|flights?|फ्लाइट|फ़्लाइट|उड़ान|हवाई") -> Service.FLIGHT
        has("bus|buses|red ?bus|abhibus|बस|रेडबस") -> Service.BUS
        has("trains?|railways?|irctc|tatkal|ट्रेन|रेल|रेलगाड़ी|आईआरसीटीसी") -> Service.TRAIN
        has("fly|plane|airfare|airlines?|indigo|air india|इंडिगो") -> Service.FLIGHT
        else -> return null
    }
    val points = cities.mapNotNull { city ->
        Regex("""(?<![\p{L}\p{M}])(?:${city.aliases})(?![\p{L}\p{M}])""").find(query)?.let { it.range.first to city }
    }.sortedBy { it.first }.map { it.second }.take(2)
    val journey = Journey(service, goal, points = points)
    return when {
        service == Service.FLIGHT && has("indigo|इंडिगो") -> journey.copy(provider = "IndiGo", url = "https://www.goindigo.in/")
        service == Service.FLIGHT && has("air india|एयर इंडिया") -> journey.copy(provider = "Air India", url = "https://www.airindia.com/")
        service == Service.FLIGHT && has("make ?my ?trip") -> journey.copy(provider = "MakeMyTrip", url = "https://www.makemytrip.com/flights/")
        service == Service.BUS && has("red ?bus|रेडबस") -> journey.copy(provider = "redBus", url = "https://www.redbus.in/")
        service == Service.BUS && has("abhibus") -> journey.copy(provider = "AbhiBus", url = "https://www.abhibus.com/")
        service == Service.HOSPITAL && has("practo") -> journey.copy(provider = "Practo", url = "https://www.practo.com/")
        else -> journey
    }
}

private val providers = setOf(
    "air.irctc.co.in", "goindigo.in", "airindia.com", "makemytrip.com", "irctc.co.in",
    "bus.irctc.co.in", "redbus.in", "abhibus.com", "ors.gov.in", "practo.com",
)

internal fun allowedPage(raw: String): Boolean {
    val url = runCatching { java.net.URI(raw) }.getOrNull() ?: return false
    val host = url.host?.lowercase() ?: return false
    if (url.scheme != "https" || url.rawUserInfo != null || url.port !in listOf(-1, 443)) return false
    if (host == "appassets.androidplatform.net") return url.path in listOf("/assets/ors/index.html", "/assets/sample-form.html")
    return host.removePrefix("www.") in providers
}

internal fun externalRequest(text: String) = Regex(
    """(?i)https?://|www\.|\b[\w-]+\.(com|org|in|net|io|co|app|dev)\b|\b(google|youtube|gmail|instagram|facebook|amazon|netflix|weather|movies?|concerts?|cricket|stocks?|pizza)\b|गूगल|यूट्यूब|मौसम|फ़िल्म""",
).containsMatchIn(text)

internal fun needsTravelMode(text: String) = !externalRequest(text) && (
    Regex("""(?i)\b(travel|trip|journey|jana|jaana)\b|जाना|यात्रा""").containsMatchIn(text) ||
        Regex("""(?i)\bfrom .+ to .+""").containsMatchIn(text) ||
        text.trim().lowercase() in listOf("book a ticket", "ticket", "टिकट")
    )

internal fun interpretedJourney(goal: String, plan: Map<String, String>): Journey? {
    val service = Service.entries.firstOrNull { it.name.equals(plan["intent"], ignoreCase = true) } ?: return null
    val points = listOf("origin", "destination").mapNotNull { field ->
        cities.firstOrNull { city ->
            city.name.equals(plan[field], ignoreCase = true) ||
                (service == Service.FLIGHT && plan[field] != null && airports[city.name] == plan[field])
        }
    }
    val journey = Journey(service, goal, points = points)
    val provider = plan["provider"] ?: return journey
    val url = when (service to provider) {
        Service.FLIGHT to "IndiGo" -> "https://www.goindigo.in/"
        Service.FLIGHT to "Air India" -> "https://www.airindia.com/"
        Service.FLIGHT to "MakeMyTrip" -> "https://www.makemytrip.com/flights/"
        Service.BUS to "redBus" -> "https://www.redbus.in/"
        Service.BUS to "AbhiBus" -> "https://www.abhibus.com/"
        Service.HOSPITAL to "Practo" -> "https://www.practo.com/"
        else -> return journey
    }
    return journey.copy(provider = provider, url = url)
}
