package org.voiseva.prototype

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlannerEndpointTest {
    @Test
    fun respectsProviderCooldownAndHandlesMissingHeaders() {
        assertEquals(12L, retrySeconds("12"))
        assertEquals(3L, retrySeconds("2.3"))
        assertEquals(30L, retrySeconds(null))
        assertEquals(30L, retrySeconds("-1"))
    }

    @Test
    fun acceptsLoopbackAndHttpsRelays() {
        assertEquals("http://127.0.0.1:8093/v1/plan", plannerEndpoint(" http://127.0.0.1:8093/ "))
        assertEquals("https://agent.example/test/v1/plan", plannerEndpoint("https://agent.example/test"))
    }

    @Test
    fun rejectsCredentialsAndRemoteCleartext() {
        assertNull(plannerEndpoint("http://agent.example"))
        assertNull(plannerEndpoint("https://credential@agent.example"))
        assertNull(plannerEndpoint("https://agent.example?a=b"))
    }
}
