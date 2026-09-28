// The six competitions combined into one player pool. `id` is the FotMob league id.
export const LEAGUES = [
  { id: 47, key: 'EPL', name: 'Premier League', short: 'PL', country: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', color: '#8b5cf6', ccode: 'ENG' },
  { id: 87, key: 'LALIGA', name: 'LaLiga', short: 'LL', country: 'Spain', flag: '🇪🇸', color: '#f43f5e', ccode: 'ESP' },
  { id: 54, key: 'BUN', name: 'Bundesliga', short: 'BL', country: 'Germany', flag: '🇩🇪', color: '#ef4444', ccode: 'GER' },
  { id: 55, key: 'SERIEA', name: 'Serie A', short: 'SA', country: 'Italy', flag: '🇮🇹', color: '#3b82f6', ccode: 'ITA' },
  { id: 53, key: 'L1', name: 'Ligue 1', short: 'L1', country: 'France', flag: '🇫🇷', color: '#22d3ee', ccode: 'FRA' },
  { id: 71, key: 'SL', name: 'Süper Lig', short: 'SL', country: 'Türkiye', flag: '🇹🇷', color: '#f59e0b', ccode: 'TUR' },
];

export const LEAGUE_BY_ID = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));
