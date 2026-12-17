// Refreshes results, fixtures and tables in data.json from free feeds, so the site stays current on its own.
// Football: football-data.org (FOOTBALL_DATA_KEY). NBA, NFL, NHL, F1, UFC and the headline: the manager's daily job.
// Cricket: CricketData.org (CRICKETDATA_KEY), at most every 6 hours to stay inside the free daily limit.
// Headline, F1, UFC, watch links and match details are left as they are (the manager's daily job updates those).
// SCORES_DRY=1 writes data.preview.json instead of data.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const FILE = 'data.json', OUTFILE = process.env.SCORES_DRY ? 'data.preview.json' : FILE;
const D = JSON.parse(readFileSync(FILE, 'utf8'));
const now = new Date();
const FD = process.env.FOOTBALL_DATA_KEY, CD = process.env.CRICKETDATA_KEY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[scores]', ...a);
const sport = k => D.sports.find(s => s.key === k);
const changed = [];

// Times in Sri Lanka time, written as dates ("Wed 16 Dec, 2:00 PM"); the page converts them for each visitor.
const TZ = 5.5 * 3600e3, DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const lk = iso => new Date(new Date(iso).getTime() + TZ);
const dstr = iso => { const d = lk(iso); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const tstr = iso => { const d = lk(iso); let h = d.getUTCHours(); const m = String(d.getUTCMinutes()).padStart(2, '0'), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${dstr(iso)}, ${h}:${m} ${ap}`; };
const ymd = d => d.toISOString().slice(0, 10), compact = d => ymd(d).replace(/-/g, '');

async function getJSON(url, headers = {}) {
  for (let t = 1; ; t++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'ScoreClub/1.0 (https://scoreclub.xyz)', ...headers }, signal: AbortSignal.timeout(25000) });
    if (r.ok) return r.json();
    if (t >= 3 || (r.status !== 429 && r.status < 500)) throw new Error(`${url.split('?')[0]} -> HTTP ${r.status}`);
    await sleep(t * 8000);
  }
}
const keepIfEmpty = (s, k, v) => { if (v && v.length) { s[k] = v; return true; } return false; };

// ---------- Football ----------
const COMPS = { PL: 'premier-league', CL: 'champions-league', PD: 'la-liga', SA: 'serie-a', BL1: 'bundesliga', FL1: 'ligue-1' };
if (FD) {
  const from = new Date(now - 10 * 864e5), to = new Date(now.getTime() + 45 * 864e5);
  for (const [code, key] of Object.entries(COMPS)) {
    const s = sport(key); if (!s) continue;
    try {
      const j = await getJSON(`https://api.football-data.org/v4/competitions/${code}/matches?dateFrom=${ymd(from)}&dateTo=${ymd(to)}`, { 'X-Auth-Token': FD });
      const nm = t => t?.shortName || t?.name;
      const ms = j.matches || [];
      const res = ms.filter(m => m.status === 'FINISHED').sort((a, b) => b.utcDate.localeCompare(a.utcDate))
        .slice(0, key === 'champions-league' ? 18 : 10).map(m => ({ h: nm(m.homeTeam), a: nm(m.awayTeam), hs: m.score?.fullTime?.home ?? 0, as: m.score?.fullTime?.away ?? 0, t: dstr(m.utcDate) }));
      const up = ms.filter(m => ['SCHEDULED', 'TIMED'].includes(m.status) && new Date(m.utcDate) > now).sort((a, b) => a.utcDate.localeCompare(b.utcDate))
        .slice(0, key === 'champions-league' ? 18 : 10).map(m => ({ h: nm(m.homeTeam), a: nm(m.awayTeam), t: tstr(m.utcDate) }));
      const a = keepIfEmpty(s, 'results', res), b = keepIfEmpty(s, 'upcoming', up);
      await sleep(7000);
      const st = await getJSON(`https://api.football-data.org/v4/competitions/${code}/standings`, { 'X-Auth-Token': FD });
      const tbl = (st.standings || []).find(x => x.type === 'TOTAL')?.table || [];
      if (tbl.length) s.table = { ...(s.table || {}), rows: tbl.map(r => [nm(r.team), r.won, r.draw, r.lost, r.points]) };
      if (a || b || tbl.length) changed.push(key);
      log(key, res.length, 'results,', up.length, 'fixtures,', tbl.length, 'table rows');
      await sleep(7000);
    } catch (e) { log(key, 'skipped:', e.message); }
  }
}

// NBA, NFL and NHL: ESPN refuses requests from GitHub, so the manager's daily job refreshes these.

// ---------- Cricket (every 6 hours) ----------
const CACHE = 'cricket-cache.json', cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
const NATIONS = ['india', 'australia', 'england', 'pakistan', 'south africa', 'new zealand', 'sri lanka', 'west indies', 'afghanistan', 'bangladesh', 'ireland', 'zimbabwe'];
const LEAGUES = /indian premier league|big bash|pakistan super league|sa20|ilt20|the hundred|lanka premier league|caribbean premier league|women's premier league|world cup|champions trophy/i;
const nat = n => NATIONS.includes(String(n || '').toLowerCase().replace(/\s+women$/, '').trim());
const big = m => (/odi|t20i|test/i.test(m.matchType || '') && (m.teams || []).every(nat)) || LEAGUES.test(m.name || '') || LEAGUES.test(m.series || '');
if (CD && (!cache.listAt || now - new Date(cache.listAt) > 6 * 3600e3)) {
  try {
    const j = await getJSON(`https://api.cricapi.com/v1/matches?apikey=${encodeURIComponent(CD)}&offset=0`);
    if (j.status !== 'success') throw new Error(j.reason || j.status);
    cache.list = (j.data || []).filter(big).map(m => ({ id: m.id, name: m.name, matchType: m.matchType, teams: m.teams, dateTimeGMT: m.dateTimeGMT, started: m.matchStarted, ended: m.matchEnded, status: m.status }));
    cache.listAt = now.toISOString();
    writeFileSync(CACHE, JSON.stringify(cache));
    log('cricket list', cache.list.length);
  } catch (e) { log('cricket list skipped:', e.message); }
}
// Upcoming cricket from the schedule list; results from the live feed's recent finished matches.
{
  const list = (cache.list || []);
  const fmt = m => { const p = String(m.name || '').split(',').map(x => x.trim()); return `${p[1] || String(m.matchType || '').toUpperCase()}${p[2] ? ' · ' + p[2] : ''}`; };
  const up = list.filter(m => !m.started && m.dateTimeGMT && new Date(m.dateTimeGMT + 'Z') > now).sort((a, b) => a.dateTimeGMT.localeCompare(b.dateTimeGMT))
    .map(m => ({ comp: fmt(m), h: m.teams?.[0], a: m.teams?.[1], t: tstr(m.dateTimeGMT + 'Z') }));
  const L = existsSync('live.json') ? JSON.parse(readFileSync('live.json', 'utf8')) : {};
  const done = (L.cricket || []).filter(m => m.st === 'done' && (nat(m.h) && nat(m.a) || LEAGUES.test(m.comp)))
    .map(m => { const w = (m.note || '').match(/^(.+?) won\b/)?.[1]; return { comp: m.comp, h: m.h, a: m.a, hs: m.hs, as: m.as, ...(w ? { w: w === m.h ? 'h' : 'a' } : {}), note: m.note, t: dstr(m.d ? m.d + 'Z' : now.toISOString()) }; });
  const isSL = m => /sri lanka/i.test(`${m.h} ${m.a}`);
  for (const [key, pick] of [['sri-lanka', isSL], ['cricket', m => !isSL(m)]]) {
    const s = sport(key); if (!s) continue;
    const u = up.filter(pick).slice(0, 6);
    if (u.length) s.upcoming = u;
    const r = done.filter(pick);
    if (r.length) { const seen = new Set(r.map(x => `${x.h}|${x.a}`)); s.results = [...r, ...(s.results || []).filter(x => !seen.has(`${x.h}|${x.a}`))].slice(0, 10); }
    // Old relative times ("Today") become wrong after a day, so drop live entries carried over from old data.
    s.live = [];
    if (u.length || r.length) changed.push(key);
  }
}

// ---------- Finish ----------
// Drop "Today"/"Tomorrow" labels left from older data, which go stale.
const relDay = /^(Today|Tomorrow)\b/;
const prevDay = (() => { if (D.updatedIso) return D.updatedIso; const m = String(D.updated || '').match(/(\d{1,2}) (\w{3}) (\d{4})/); return m ? new Date(Date.UTC(+m[3], MON.indexOf(m[2]), +m[1], 6)).toISOString() : now.toISOString(); })();
for (const s of D.sports) for (const k of ['results', 'upcoming']) for (const x of s[k] || []) if (relDay.test(x.t || '')) x.t = x.t.replace(relDay, m => dstr(new Date(new Date(prevDay).getTime() + (m === 'Tomorrow' ? 864e5 : 0)).toISOString()));
// Remove fixtures whose start time has passed (they show up again as results).
const parseT = t => { const m = String(t || '').match(/(\d{1,2}) (\w{3})(?:, (\d{1,2}):(\d{2}) (AM|PM))?/); if (!m) return null; const y = now.getUTCFullYear(), mo = MON.indexOf(m[2]);
  let H = m[3] ? (+m[3] % 12) + (m[5] === 'PM' ? 12 : 0) : 23; const ms = Date.UTC(mo < now.getUTCMonth() - 6 ? y + 1 : mo > now.getUTCMonth() + 6 ? y - 1 : y, mo, +m[1], H, m[4] ? +m[4] : 59) - TZ; return ms; };
for (const s of D.sports) if (s.upcoming) s.upcoming = s.upcoming.filter(x => { const t = parseT(x.t); return t == null || t > now.getTime() - 3 * 3600e3; });
const d = lk(now.toISOString()); let h = d.getUTCHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
D.updated = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${h}:${String(d.getUTCMinutes()).padStart(2, '0')} ${ap} (Colombo)`;
D.updatedIso = now.toISOString();
D.scoresBy = 'auto';
writeFileSync(OUTFILE, JSON.stringify(D));
log('wrote', OUTFILE, 'updated:', [...new Set(changed)].join(', ') || 'nothing new');
