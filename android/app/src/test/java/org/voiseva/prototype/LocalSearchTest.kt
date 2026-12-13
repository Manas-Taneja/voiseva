package org.voiseva.prototype

import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class LocalSearchTest {
    private val today = LocalDate.of(2026, 12, 13)
    private fun parse(text: String) = localSearch(text, today)

    @Test fun resolvesTravelWithoutAi() {
        assertEquals(mapOf("service" to "flight", "origin" to "BOM", "destination" to "DEL", "date" to "2026-12-15"),
            parse("Find me a flight from Bombay to Delhi in two days"))
        assertEquals(mapOf("service" to "train", "origin" to "Mumbai Central", "destination" to "New Delhi", "date" to "2026-12-14"),
            parse("Find a train from Mumbai Central to New Delhi tomorrow"))
        assertEquals("MMCT", parse("Train from Mumbai Central (MMCT) to New Delhi (NDLS) tomorrow")?.get("origin"))
        assertEquals(mapOf("service" to "bus", "origin" to "Mumbai", "destination" to "Pune", "date" to "2026-12-13"),
            parse("Find a bus from Mumbai to Pune today"))
    }

    @Test fun irctcTravelModes() {
        assertEquals("BOM", parse("Find an IRCTC Air flight from Mumbai to Delhi tomorrow")?.get("origin"))
        assertEquals("Pune", parse("Book an IRCTC bus from Mumbai to Pune tomorrow")?.get("destination"))
    }

    @Test fun datesAndClarifications() {
        val goal = "Flight from Mumbai to Delhi"
        assertEquals(dateQuestion, parse(goal)?.get("question"))
        assertEquals("2026-12-15", parse("$goal on 15th December")?.get("date"))
        assertEquals("2027-01-01", parse("$goal 1 Jan")?.get("date"))
        assertNull(parse("$goal 31 February"))
        assertNull(parse("$goal 1 January 2026"))
    }

    @Test fun preservesAppointmentDetails() {
        val route = parse("Show the Medicine calendar for a new appointment at AIIMS New Delhi Main Hospital")
        assertEquals("medicine", route?.get("department"))
        assertEquals("new", route?.get("visit"))
        assertEquals("aiims new delhi main hospital", route?.get("hospital"))
    }

    @Test fun leavesComplexRequestsIntact() {
        assertNull(parse("Find a flight from Mumbai to Delhi tomorrow for two adults"))
        assertNull(parse("Find a train from Mumbai to Delhi tomorrow via Jaipur"))
        assertNull(parse("Open Google"))
        assertNull(parse("Book a bus from Mumbai to Mumbai today"))
    }
}
