package app.calendariociclismo.android.util

import org.junit.Assert.assertEquals
import org.junit.Test

class SearchLogicTest {
    private fun rider(id: String, name: String) =
        SearchLogic.Rider(id, name, null, null, null, "", null, null)

    private fun search(query: String, vararg riders: SearchLogic.Rider): List<SearchLogic.Result> {
        val source = SearchLogic.Source(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), riders.toList())
        return SearchLogic.search(SearchLogic.entries(source) { false }, query, "2026-12-21")
    }

    /** Con la clave repetida, la lista de Compose cerraba la app (Android 910). */
    @Test
    fun `varios corredores en la misma busqueda tienen claves distintas`() {
        val results = search("po", rider("1", "Tadej Pogačar"), rider("2", "Paul Poels"), rider("3", "Domenico Pozzovivo"))
        assertEquals(3, results.size)
        assertEquals(3, results.map { it.key }.toSet().size)
    }

    @Test
    fun `una fila repetida sale una sola vez`() {
        assertEquals(1, search("po", rider("1", "Tadej Pogačar"), rider("1", "Tadej Pogačar")).size)
    }
}
