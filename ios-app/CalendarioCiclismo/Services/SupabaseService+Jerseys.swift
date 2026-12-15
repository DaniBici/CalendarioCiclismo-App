import Foundation
import Supabase

/// Maillots de líder y de campeón (RPC `race_jerseys` y tabla
/// `champion_jersey_designs`). Espejo de `loadRaceJerseys` y
/// `loadJerseyDesigns` de js/jerseys.js. Un fallo deja la pantalla sin
/// maillots, nunca sin resultados.
extension SupabaseService {
    private struct RaceJerseysParams: Encodable {
        let p_race_id: String
    }

    func raceJerseyRows(raceId: String) async -> [RaceJerseyRow] {
        (try? await client.rpc("race_jerseys", params: RaceJerseysParams(p_race_id: raceId)).execute().value) ?? []
    }

    /// Diseños de campeón de las claves que aparecen en `rows` (y su variante
    /// «:female»), con caché por clave durante la sesión: la tabla entera pesa
    /// demasiado para leerla en cada pantalla.
    func championJerseyDesigns(for rows: [RaceJerseyRow]) async -> [ChampionJerseyDesign] {
        var keys = Set<String>()
        for row in rows where row.jerseyKind == "champion" {
            if let key = row.designKey { keys.insert(key); keys.insert(key + ":female") }
        }
        let missing = await JerseyDesignsCache.shared.claim(keys)
        if !missing.isEmpty,
           let fetched: [ChampionJerseyDesign] = try? await client.from("champion_jersey_designs")
            .select("key,spec")
            .in("key", values: missing.sorted())
            .execute()
            .value {
            await JerseyDesignsCache.shared.store(fetched)
        }
        return await JerseyDesignsCache.shared.designs(for: keys)
    }

    /// Maillots de la carrera listos para pintar, con los rótulos propios de
    /// sus clasificaciones en el idioma de la app.
    func raceJerseys(raceId: String, gender: String?, classificationConfig: [RaceClassificationConfig]) async -> RaceJerseys {
        let rows = await raceJerseyRows(raceId: raceId)
        return RaceJerseys(rows: rows, designs: await championJerseyDesigns(for: rows), gender: gender,
                           classLabels: Self.jerseyClassLabels(classificationConfig))
    }

    static func jerseyClassLabels(_ classificationConfig: [RaceClassificationConfig]) -> [String: String] {
        let en = LocaleService.isEnglish
        var labels: [String: String] = [:]
        for config in classificationConfig {
            if let label = en ? config.labelEn : config.labelEs, !label.isEmpty { labels[config.classKind] = label }
        }
        return labels
    }
}

actor JerseyDesignsCache {
    static let shared = JerseyDesignsCache()
    private var byKey: [String: ChampionJerseyDesign] = [:]
    private var requested = Set<String>()

    /// Claves aún no pedidas; quedan marcadas como pedidas.
    func claim(_ keys: Set<String>) -> Set<String> {
        let missing = keys.subtracting(requested)
        requested.formUnion(missing)
        return missing
    }

    func store(_ rows: [ChampionJerseyDesign]) {
        for row in rows { byKey[row.key] = row }
    }

    func designs(for keys: Set<String>) -> [ChampionJerseyDesign] { keys.compactMap { byKey[$0] } }
}
