// Fetches live scores from free APIs and writes live.json for the site.
// Football: football-data.org (free key, delayed scores). Cricket: CricketData.org (free key, 100 calls/day).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = 'live.json';
const now = new Date();
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const out = { ...prev };
const FD = process.env.FOOTBALL_DATA_KEY, CD = process.env.CRICKETDATA_KEY;
const COMPS = { PL: 'premier-league', CL: 'champions-league', PD: 'la-liga', SA: 'serie-a', BL1: 'bundesliga', FL1: 'ligue-1' };
const day = d => d.toISOString().slice(0, 10);
const recent = (iso, h) => now - new Date(iso) < h * 3600e3;

async function getJSON(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url.split('?')[0]} -> HTTP ${r.status}`);
  return r.json();
}

if (FD) {
  try {
    const y = new Date(now - 864e5);
    const j = await getJSON(`https://api.football-data.org/v4/matches?competitions=${Object.keys(COMPS).join(',')}&dateFrom=${day(y)}&dateTo=${day(now)}`, { 'X-Auth-Token': FD });
    out.football = (j.matches || []).flatMap(m => {
      const key = COMPS[m.competition?.code]; if (!key) return [];
      const live = m.status === 'IN_PLAY' || m.status === 'PAUSED';
      const done = m.status === 'FINISHED' && recent(m.utcDate, 20);
      if (!live && !done) return [];
      const ft = m.score?.fullTime || {};
      return [{ key, st: live ? 'live' : 'done', h: m.homeTeam?.shortName || m.homeTeam?.name, a: m.awayTeam?.shortName || m.awayTeam?.name,
        hs: ft.home ?? 0, as: ft.away ?? 0, t: m.status === 'PAUSED' ? 'Half-time' : live ? 'LIVE' : 'Full time', utc: m.utcDate }];
    });
    out.fcomps = Object.values(COMPS);
    out.footballAt = now.toISOString();
  } catch (e) { console.log('Football skipped:', e.message); }
}

// Cricket: at most one call every 15 minutes, to stay inside 100 calls a day.
if (CD && (!prev.cricketAt || now - new Date(prev.cricketAt) >= 14.5 * 60e3)) {
  try {
    const j = await getJSON(`https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(CD)}&offset=0`);
    if (j.status !== 'success') throw new Error(j.reason || j.status);
    const inn = (m, team) => (m.score || []).filter(s => String(s.inning || '').toLowerCase().startsWith(String(team).toLowerCase()))
      .map(s => `${s.r}/${s.w}${s.o != null ? ` (${s.o})` : ''}`).join(' & ');
    out.cricket = (j.data || []).flatMap(m => {
      const live = m.matchStarted && !m.matchEnded;
      const done = m.matchEnded && m.dateTimeGMT && recent(m.dateTimeGMT + 'Z', 30);
      if (!live && !done) return [];
      const [h, a] = m.teams || [];
      const parts = String(m.name || '').split(',').map(s => s.trim());
      return [{ st: live ? 'live' : 'done', comp: parts.slice(1, 3).join(' · ') || String(m.matchType || '').toUpperCase(), h, a, hs: inn(m, h), as: inn(m, a), note: m.status, t: live ? 'LIVE' : 'Result' }];
    });
    out.cricketAt = now.toISOString();
  } catch (e) { console.log('Cricket skipped:', e.message); }
}

// Only rewrite the file when scores changed, or every 30 minutes as a heartbeat.
const body = o => JSON.stringify({ football: o.football || [], cricket: o.cricket || [] });
const changed = body(out) !== body(prev);
const stale = !prev.updated || now - new Date(prev.updated) > 30 * 60e3;
if (changed || stale) {
  out.updated = now.toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`live.json written: ${(out.football || []).length} football, ${(out.cricket || []).length} cricket`);
} else console.log('No change');
