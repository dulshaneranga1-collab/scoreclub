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
    const crests = { ...(prev.crests || {}) };
    const addCrest = (t, url) => { if (!url) return; for (const n of [t?.shortName, t?.name]) if (n) crests[n] = url; };
    (j.matches || []).forEach(m => { addCrest(m.homeTeam, m.homeTeam?.crest); addCrest(m.awayTeam, m.awayTeam?.crest); });
    if (!prev.crestsAt || now - new Date(prev.crestsAt) > 24 * 3600e3) {
      for (const code of Object.keys(COMPS)) {
        try { const t = await getJSON(`https://api.football-data.org/v4/competitions/${code}/teams`, { 'X-Auth-Token': FD });
          (t.teams || []).forEach(x => addCrest(x, x.crest)); } catch (e) { console.log('Crests skipped for', code, e.message); }
      }
      out.crestsAt = now.toISOString();
    }
    out.crests = crests;
    out.fcomps = Object.values(COMPS);
    out.footballAt = now.toISOString();
  } catch (e) { console.log('Football skipped:', e.message); }
}

// Cricket: at most one call every 15 minutes, to stay inside 100 calls a day.
if (CD && (!prev.cricketAt || now - new Date(prev.cricketAt) >= 15.5 * 60e3)) {
  try {
    // currentMatches returns 25 matches per page. On busy days (many domestic games) internationals can sit on any page,
    // so step through every page in turn (still one call per run, inside the 100-a-day limit) and keep the other pages' last data.
    // The file also holds scores.mjs's schedule list (list, listAt), so keep every other key when writing it.
    const CACHE = 'cricket-cache.json', cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
    const pagesN = Math.max(1, Math.ceil((cache.total || 0) / 25));
    const off = Number.isInteger(cache.off) ? (cache.off + 25) % (pagesN * 25) : 0;
    const j = await getJSON(`https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(CD)}&offset=${off}`);
    if (j.status !== 'success') throw new Error(j.reason || j.status);
    const total = j.info?.totalRows || 0;
    const keep = m => (m.matchStarted && !m.matchEnded) || (m.matchEnded && m.dateTimeGMT && recent(m.dateTimeGMT + 'Z', 30));
    const pages = Object.fromEntries(Object.entries({ ...(cache.pages || {}), [off]: (j.data || []).filter(keep) }).filter(([k]) => +k < total));
    writeFileSync(CACHE, JSON.stringify({ ...cache, off, total, pages }));
    const ids = new Set((j.data || []).map(m => m.id));
    j.data = [...(j.data || []), ...Object.entries(pages).filter(([k]) => +k !== off).flatMap(([, v]) => v).filter(m => !ids.has(m.id) && keep(m))];
    console.log(`Cricket feed: page ${off / 25 + 1} of ${Math.ceil(total / 25)}, ${j.data.length} of ${total} matches`);
    const fmt = s => `${s.r}/${s.w}${s.o != null ? ` (${s.o})` : ''}`;
    // Give each innings to the team named in it; in one-innings games (T20/ODI) each side bats once.
    const split = m => {
      const [h, a] = m.teams || [], out = { [h]: [], [a]: [] };
      const lc = x => String(x || '').toLowerCase();
      (m.score || []).forEach((s, i) => {
        const t = lc(s.inning), hit = [h, a].filter(n => t.startsWith(lc(n)));
        const who = hit.length === 1 ? hit[0] : hit.length > 1 ? hit.sort((x, y) => y.length - x.length)[0] : (i % 2 ? a : h);
        out[who].push(s);
      });
      if (!/test/i.test(m.matchType || '')) for (const [x, y] of [[h, a], [a, h]]) if (out[x].length > 1 && !out[y].length) out[y].push(out[x].pop());
      return { hs: out[h].map(fmt).join(' & '), as: out[a].map(fmt).join(' & ') };
    };
    const crests = { ...(out.crests || prev.crests || {}) };
    (j.data || []).forEach(m => (m.teamInfo || []).forEach(t => { if (t.img && !/icon512/.test(t.img) && t.name) crests[t.name] = t.img; }));
    out.crests = crests;
    out.cricket = (j.data || []).flatMap(m => {
      const live = m.matchStarted && !m.matchEnded;
      const done = m.matchEnded && m.dateTimeGMT && recent(m.dateTimeGMT + 'Z', 30);
      if (!live && !done) return [];
      const [h, a] = m.teams || [];
      const parts = String(m.name || '').split(',').map(s => s.trim());
      return [{ st: live ? 'live' : 'done', comp: parts.slice(1, 3).join(' · ') || String(m.matchType || '').toUpperCase(), h, a, ...split(m), note: m.status, t: live ? 'LIVE' : 'Result', d: m.dateTimeGMT }];
    });
    out.cricketAt = now.toISOString();
  } catch (e) { console.log('Cricket skipped:', e.message); }
}

// Only rewrite the file when scores changed, or every 30 minutes as a heartbeat.
const body = o => JSON.stringify({ football: o.football || [], cricket: o.cricket || [], crests: o.crests || {} });
const changed = body(out) !== body(prev);
const stale = !prev.updated || now - new Date(prev.updated) > 30 * 60e3;
if (changed || stale) {
  out.updated = now.toISOString();
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`live.json written: ${(out.football || []).length} football, ${(out.cricket || []).length} cricket`);
} else console.log('No change');
