package app.calendariociclismo.android.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Umbrales de las teselas de la ficha de etapa (`docs/memory/apps-rediseno.md`). */
class StageTileLevelsTest {

    @Test fun distance_thresholds() {
        assertEquals(1, StageTileLevels.distanceLevel(149.9))
        assertEquals(2, StageTileLevels.distanceLevel(150.0))
        assertEquals(2, StageTileLevels.distanceLevel(174.9))
        assertEquals(3, StageTileLevels.distanceLevel(175.0))
        assertEquals(4, StageTileLevels.distanceLevel(200.0))
        assertEquals(5, StageTileLevels.distanceLevel(225.0))
        assertNull(StageTileLevels.distanceLevel(null))
        assertNull(StageTileLevels.distanceLevel(0.0))
    }

    @Test fun elevation_thresholds() {
        assertEquals(1, StageTileLevels.elevationLevel(999))
        assertEquals(2, StageTileLevels.elevationLevel(1000))
        assertEquals(3, StageTileLevels.elevationLevel(1750))
        assertEquals(4, StageTileLevels.elevationLevel(2500))
        assertEquals(5, StageTileLevels.elevationLevel(3250))
        assertNull(StageTileLevels.elevationLevel(null))
    }

    @Test fun type_levels_and_summit_bump() {
        assertEquals(1, StageTileLevels.typeLevel("flat", null))
        assertEquals(1, StageTileLevels.typeLevel("ttt", null))
        assertEquals(2, StageTileLevels.typeLevel("itt", null))
        assertEquals(3, StageTileLevels.typeLevel("cobbles", null))
        assertEquals(4, StageTileLevels.typeLevel("medium_mountain", null))
        assertEquals(5, StageTileLevels.typeLevel("high_mountain", null))
        // Final en alto o cronoescalada secundaria: +1, con tope en 5.
        assertEquals(2, StageTileLevels.typeLevel("flat", "summit_finish"))
        assertEquals(5, StageTileLevels.typeLevel("medium_mountain", "summit_finish"))
        assertEquals(5, StageTileLevels.typeLevel("high_mountain", "chrono_climb"))
        assertNull(StageTileLevels.typeLevel("unknown", null))
        assertNull(StageTileLevels.typeLevel(null, "summit_finish"))
    }

    @Test fun finish_gradient_thresholds() {
        assertEquals(1, StageTileLevels.finishLevel(2.9))
        assertEquals(2, StageTileLevels.finishLevel(3.0))
        assertEquals(3, StageTileLevels.finishLevel(4.5))
        assertEquals(4, StageTileLevels.finishLevel(6.1))
        assertEquals(5, StageTileLevels.finishLevel(8.0))
        assertNull(StageTileLevels.finishLevel(null))
    }
}
