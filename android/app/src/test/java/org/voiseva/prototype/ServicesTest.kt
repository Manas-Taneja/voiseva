package org.voiseva.prototype

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServicesTest {
    @Test
    fun onlyUseStationCodesFromTheCurrentChoices() {
        val question = "Which station in Mumbai Central? MUMBAI CENTRAL - MMCT, MUMBAI CENTRAL - BCT"
        assertEquals("MMCT", stationAnswer(question, "M M C T"))
        assertEquals("BCT", stationAnswer(question, "bct"))
        assertNull(stationAnswer(question, "NDLS"))
    }

    @Test
    fun defaultsAndCityOrder() {
        val trip = requireNotNull(routeGoal("Find a flight from Mumbai to Delhi tomorrow"))
        assertEquals("https://www.air.irctc.co.in/", trip.url)
        for (goal in listOf("IRCTC Air", "book flights on IRCTC", "आईआरसीटीसी एयर")) {
            assertEquals("IRCTC Air", routeGoal(goal)?.provider)
        }
        assertEquals(listOf("Mumbai", "Delhi"), trip.points.map { it.name })
        assertEquals("https://www.irctc.co.in/nget/train-search", routeGoal("train ticket")?.url)
        assertEquals("IRCTC Bus", routeGoal("book a bus")?.provider)
        assertEquals("https://www.bus.irctc.co.in/home", routeGoal("IRCTC buses")?.url)
        assertEquals("redBus", routeGoal("use redBus")?.provider)
        assertEquals("ORS", routeGoal("hospital appointment in Delhi")?.provider)
    }

    @Test
    fun unsupportedRequestsStayOnTheHomeScreen() {
        for (request in listOf("open Google", "go to youtube.com", "weather in Mumbai", "book movie tickets",
            "search Google for flights", "play music", "गूगल खोलो")) {
            assertNull(routeGoal(request))
            assertEquals(false, needsTravelMode(request))
        }
        assertEquals(true, needsTravelMode("I want to travel from Delhi to Pune"))
    }

    @Test
    fun restrictsBrowserNavigationToServiceSites() {
        Service.entries.forEach { assertEquals(true, allowedPage(it.url)) }
        for (url in listOf("https://www.google.com/", "https://www.ixigo.com/flights",
            "https://air.irctc.co.in.example.org/",
            "https://irctc.co.in.example.com/", "https://www.irctc.co.in@google.com/",
            "javascript:alert(1)", "http://www.redbus.in/")) {
            assertEquals(false, allowedPage(url))
        }
    }

    @Test
    fun hindiAndProviderOverrides() {
        assertEquals("IndiGo", routeGoal("इंडिगो की फ्लाइट")?.provider)
        assertEquals("IRCTC", routeGoal("use IRCTC to book train tickets")?.provider)
        assertEquals("Practo", routeGoal("Find a doctor on Practo")?.provider)
        assertEquals("AbhiBus", routeGoal("Use AbhiBus")?.provider)
        assertEquals("Delhi", routeGoal("दिल्ली एम्स में दिखाना है")?.points?.single()?.name)
        assertEquals(Service.BUS, routeGoal("मुंबई से पुणे बस")?.service)
        assertNull(routeGoal("I need a ticket"))
        assertNull(routeGoal("business news"))
    }
}
