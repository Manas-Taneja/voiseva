package org.voiseva.prototype

import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechLocalesTest {
    @Test
    fun englishHasFallbacksBeyondIndianEnglish() {
        assertEquals(
            listOf(Locale.forLanguageTag("en-IN"), Locale.US, Locale.ENGLISH, Locale.FRANCE),
            speechLocales("Read this page aloud.", Locale.FRANCE),
        )
    }

    @Test
    fun hindiUsesHindiEvenWhenThePhoneUsesEnglish() {
        assertEquals(
            listOf(Locale.forLanguageTag("hi-IN"), Locale.forLanguageTag("hi"), Locale.US),
            speechLocales("पेज का शीर्षक और जानकारी सुनिए।", Locale.US),
        )
    }
}
