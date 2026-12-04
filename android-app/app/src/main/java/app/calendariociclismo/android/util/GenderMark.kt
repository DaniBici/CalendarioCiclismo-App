package app.calendariociclismo.android.util

/**
 * Marca de género del calendario (Mes y Temporada). Solo con la lista mixta
 * (ambos géneros marcados: Todas o Pro): ♀ y ♂ por igual en todas las pruebas
 * con género. Con un filtro de un solo género no aporta nada y no sale.
 * Espejo de `genderMark` de `js/shared.js` y de iOS.
 */
object GenderMark {
    /** La lista es mixta cuando el filtro de género deja pasar los dos géneros. */
    fun isMixedList(selectedGenders: Set<String>): Boolean =
        "male" in selectedGenders && "female" in selectedGenders

    /** `"female"` o `"male"` si la fila lleva marca; null en el resto de casos. */
    fun kind(gender: String?, mixedList: Boolean): String? =
        if (mixedList && (gender == "female" || gender == "male")) gender else null
}
