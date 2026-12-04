package app.calendariociclismo.android.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Marca de género del calendario: solo con la lista mixta; Gran Vuelta por slug. */
class GenderMarkTest {

    @Test fun mixed_list_needs_both_genders() {
        assertTrue(GenderMark.isMixedList(setOf("male", "female")))
        assertFalse(GenderMark.isMixedList(setOf("female")))
        assertFalse(GenderMark.isMixedList(setOf("male")))
        assertFalse(GenderMark.isMixedList(emptySet()))
    }

    @Test fun mark_only_in_mixed_list_with_known_gender() {
        assertEquals("female", GenderMark.kind("female", mixedList = true))
        assertEquals("male", GenderMark.kind("male", mixedList = true))
        assertNull(GenderMark.kind("female", mixedList = false))
        assertNull(GenderMark.kind("male", mixedList = false))
        assertNull(GenderMark.kind(null, mixedList = true))
        assertNull(GenderMark.kind("mixed", mixedList = true))
    }

    @Test fun grand_tour_detected_by_slug() {
        assertEquals(GrandTour.TOUR, GrandTour.fromSlug("tour-de-francia-2026"))
        assertEquals(GrandTour.TOUR, GrandTour.fromSlug("tour-de-france-femmes-2026"))
        assertEquals(GrandTour.GIRO, GrandTour.fromSlug("giro-de-italia-2027"))
        assertEquals(GrandTour.GIRO, GrandTour.fromSlug("giro-ditalia-women-2027"))
        assertEquals(GrandTour.VUELTA, GrandTour.fromSlug("la-vuelta-2026"))
        assertEquals(GrandTour.VUELTA, GrandTour.fromSlug("la-vuelta-femenina-2026"))
        assertNull(GrandTour.fromSlug("giro-della-toscana-2027"))
        assertNull(GrandTour.fromSlug("la-vuelta-a-burgos-2027"))
        assertNull(GrandTour.fromSlug(null))
    }
}
