package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * Clasificación de cada Campeonato Nacional en su slot del grid de Campeonatos:
 * dos carreras en el mismo slot se pisan sin aviso.
 */
class ChampionshipsConfigTest {

    @Test fun slot_table() {
        data class Case(val name: String, val gender: String?, val primaryType: String?, val expected: ChampionshipsConfig.Slot)
        val cases = listOf(
            Case("Campeonato de España de ruta", null, null, ChampionshipsConfig.Slot.LINEA_MASC),
            Case("Campeonato de España CRI", null, null, ChampionshipsConfig.Slot.CRI_MASC),
            Case("Campeonato Nacional contrarreloj", null, null, ChampionshipsConfig.Slot.CRI_MASC),
            Case("Campeonato de Francia femenino", null, null, ChampionshipsConfig.Slot.LINEA_FEM),
            Case("Championnat de France", "female", null, ChampionshipsConfig.Slot.LINEA_FEM),
            Case("Campeonato de Italia sub-23", null, null, ChampionshipsConfig.Slot.LINEA_SUB23_M),
            Case("Campeonato U23 CRI femenino", null, null, ChampionshipsConfig.Slot.CRI_SUB23_F),
            // Sin pista en el nombre → primaryType de la jornada.
            Case("Campeonato de Bélgica", null, "itt", ChampionshipsConfig.Slot.CRI_MASC),
            // "línea" en el nombre prevalece sobre primaryType=itt.
            Case("Campeonato de Bélgica en línea", null, "itt", ChampionshipsConfig.Slot.LINEA_MASC),
        )
        for (c in cases) {
            assertEquals("${c.name} gender=${c.gender} primaryType=${c.primaryType}", c.expected, slotOf(c.name, c.gender, c.primaryType))
        }
    }

    @Test fun active_edition_follows_madrid_year() {
        // 31-dic 23:30 UTC ya es 1-ene en Madrid.
        assertEquals(2026, ChampionshipsConfig.activeEdition(Instant.parse("2026-12-31T22:59:00Z")).year)
        assertEquals(2027, ChampionshipsConfig.activeEdition(Instant.parse("2026-12-31T23:30:00Z")).year)
        assertEquals(2027, ChampionshipsConfig.activeEdition(Instant.parse("2027-06-23T10:00:00Z")).year)
        // Sin edición configurada para el año, rige la más reciente.
        assertEquals(2027, ChampionshipsConfig.activeEdition(Instant.parse("2030-06-23T10:00:00Z")).year)
    }

    @Test fun edition_dates_cover_the_seven_days() {
        for (edition in ChampionshipsConfig.EDITIONS) {
            assertEquals(7, edition.dates.size)
            assertTrue(edition.rangeStart in edition.dates && edition.rangeEnd in edition.dates)
            assertTrue(edition.todayFilterStart in edition.dates)
        }
        assertEquals(setOf("2027-06-21", "2027-06-22", "2027-06-23", "2027-06-24",
            "2027-06-25", "2027-06-26", "2027-06-27"), ChampionshipsConfig.EDITIONS.first { it.year == 2027 }.dates)
    }

    @Test fun calendar_year_uses_madrid_time() {
        assertEquals(2026, RaceLogic.calendarYear(Instant.parse("2026-12-31T22:59:00Z")))
        assertEquals(2027, RaceLogic.calendarYear(Instant.parse("2026-12-31T23:00:00Z")))
    }

    private fun slotOf(name: String, gender: String? = null, primaryType: String? = null): ChampionshipsConfig.Slot {
        val race = Race(id = "r1", name = name, uciCategory = "CN", gender = gender, countryCode = "ES")
        val rd = RaceDay(id = "rd1", dateKey = "2026-06-27", primaryType = primaryType)
        return ChampionshipsConfig.slot(race, rd)
    }
}
