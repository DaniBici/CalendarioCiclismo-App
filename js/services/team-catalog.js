function isHistoricalCatalogTeam(team) {
  return team?.historicalCatalogOnly === true;
}

export function activeCatalogTeams(teams) {
  return (teams || []).filter(team => !isHistoricalCatalogTeam(team));
}

