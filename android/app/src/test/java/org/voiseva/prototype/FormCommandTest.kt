package org.voiseva.prototype

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FormCommandTest {
    @Test
    fun typedFillPreservesLabelAndValue() {
        assertEquals(
            FormCommand("fill", "Guests with children", "Asha = guest."),
            parseCommand("fill Guests with children = Asha = guest."),
        )
    }

    @Test
    fun acceptsSpokenEnglishAndRemovesTerminalDictationPunctuation() {
        assertEquals(FormCommand("highlight", "Mobile Number"), parseCommand("Highlight Mobile Number.", spoken = true))
        assertEquals(FormCommand("fill", "Attendee name", "Asha Rao"), parseCommand("Fill Attendee name with Asha Rao.", spoken = true))
    }

    @Test
    fun acceptsSpokenHindiWithVisibleFieldLabel() {
        assertEquals(FormCommand("highlight", "Mobile Number"), parseCommand("Mobile Number को दिखाइए।", spoken = true))
        val result = parseCommand("Attendee name में आशा राव भरें।", spoken = true)
        assertEquals(FormCommand("fill", "Attendee name", "आशा राव"), result)
        assertEquals(result, parseCommand(result!!.asText()))
    }

    @Test
    fun declinesIncompleteAndUnsupportedCommands() {
        assertNull(parseCommand("fill Mobile Number = "))
        assertNull(parseCommand("press submit"))
    }
}
