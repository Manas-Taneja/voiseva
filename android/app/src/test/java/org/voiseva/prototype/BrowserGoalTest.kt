package org.voiseva.prototype

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BrowserGoalTest {
    @Test
    fun plansSearchAndClicksAcrossPages() {
        assertEquals(
            listOf(BrowserStep("search", "Pride and Prejudice"), BrowserStep("result", result = 1),
                BrowserStep("click", "Read online")),
            parseBrowserGoal("Search for Pride and Prejudice, then open the first result and click Read online."),
        )
    }

    @Test
    fun translatesFindIntoSearchAndOpen() {
        assertEquals(listOf(BrowserStep("search", "menu options"), BrowserStep("result", result = 1)),
            parseBrowserGoal("Please find me menu options."))
    }

    @Test
    fun translatesHindiInstructions() {
        assertEquals(listOf(BrowserStep("search", "Pride and Prejudice"), BrowserStep("result", result = 1)),
            parseBrowserGoal("Pride and Prejudice खोजो फिर पहला नतीजा खोलो।"))
    }

    @Test
    fun readsPageAndRejectsUnrecognizedGoals() {
        assertEquals(listOf(BrowserStep("read")), parseBrowserGoal("Read this page."))
        assertNull(parseBrowserGoal("Book an international flight for me"))
    }
}
