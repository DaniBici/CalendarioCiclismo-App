package app.calendariociclismo.android.util

import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** En español, el puesto de equipos femeninos y corredoras lleva «ª». */
class TeamsOrdinalTest {
    @Before fun spanish() { LocaleHolder.current = Locale("es", "ES") }

    @Test
    fun `el ordinal concuerda con el genero`() {
        assertEquals("1.ª", TeamsLogic.ordinal(1, feminine = true))
        assertEquals("1.º", TeamsLogic.ordinal(1, feminine = false))
        assertEquals("12.ª", TeamsLogic.positionText(12, feminine = true))
        assertEquals("—", TeamsLogic.positionText(null, feminine = true))
    }
}
