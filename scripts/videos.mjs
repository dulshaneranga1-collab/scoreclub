// Collects the latest official highlight videos from each league's own YouTube channel.
// Uses public channel pages and RSS feeds (no API key). Writes videos.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = 'videos.json';
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const now = new Date();
if (prev.updated && now - new Date(prev.updated) < 55 * 60e3 && !process.env.FORCE_VIDEOS) {
  console.log('Videos fresh, skipping'); process.exit(0);
}
// Official channels by handle, tried in order.
const CH = {
  cricket: ['ICC', 'ICCCricket'],
  'premier-league': ['premierleague'],
  'champions-league': ['UEFA', 'ChampionsLeague'],
  'la-liga': ['LaLiga', 'LaLigaEASPORTS'],
  'serie-a': ['SerieA', 'seriea'],
  bundesliga: ['Bundesliga', 'bundesliga'],
  'ligue-1': ['Ligue1', 'Ligue1UberEats', 'ligue1mcdonalds'],
  f1: ['Formula1', 'F1'],
  nba: ['NBA'],
  nfl: ['NFL'],
  nhl: ['NHL'],
  ufc: ['UFC'],
};
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'en-GB,en;q=0.8', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const get = async url => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
const dec = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const ids = { ...(prev.channels || {}) };
async function channelId(sport) {
  if (ids[sport]) return ids[sport];
  for (const h of CH[sport]) {
    try {
      const html = await get(`https://www.youtube.com/@${h}`);
      const m = html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || html.match(/"channelId":"(UC[\w-]{22})"/);
      if (m) { ids[sport] = { id: m[1], handle: h }; return ids[sport]; }
    } catch (e) { console.log(`  @${h}: ${e.message}`); }
  }
  return null;
}
// Skip clips whose titles are clearly not in English: one strong foreign word, or two common ones.
const STRONG = /\b(sintesi|todos|goles|resumen|jornada|journ[ée]e|meilleur|zapping|r[ée]sum[ée]|tutti|partita|giornata|buts|semaine|temporada|partido|spieltag|zusammenfassung|faits|saillants|rimonta|vincere|torna|recuerdos|leyendas|quedamos|cosas|buenas|ann[ée]es|documentaire|m[ée]rite|avec|previa|jugadas|mejores|f[úu]tbol|nuestro|nuestra|ganar|victoire|d[ée]faite|vittoria|sconfitta|gol de|golazo)\b/i;
const COMMON = /\b(de|la|le|les|del|al|con|sus|y|el|los|las|nos|qui|il|di|da|des|du|et|un|una|une|per|frente|hoy|sur|pour|nel|della|dello|degli)\b/gi;
const nonEnglish = t => STRONG.test(t) || (t.match(COMMON) || []).length >= 2;
const HL = /highlight|extended|recap|all goals|race highlights|full fight|knockout|best of|\bv\b|\bvs\.?\b/i;
const items = [];
for (const sport of Object.keys(CH)) {
  const ch = await channelId(sport);
  if (!ch) { console.log(`${sport}: no channel found`); continue; }
  try {
    const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`);
    const chName = dec((xml.match(/<author>\s*<name>([^<]+)<\/name>/) || [])[1] || ch.handle);
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]).map(e => ({
      id: (e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1],
      title: dec((e.match(/<title>([^<]*)<\/title>/) || [])[1] || ''),
      published: (e.match(/<published>([^<]+)<\/published>/) || [])[1],
      shorts: /\/shorts\//.test(e),
    })).filter(v => v.id && v.title && !v.shorts && !/#shorts?\b/i.test(v.title) && !nonEnglish(v.title));
    const fresh = entries.filter(v => now - new Date(v.published) < 21 * 864e5);
    const ranked = [...fresh.filter(v => HL.test(v.title)), ...fresh.filter(v => !HL.test(v.title))].slice(0, 8);
    ranked.forEach(v => items.push({ sport, ...v, channel: chName }));
    console.log(`${sport}: ${ranked.length} videos from ${chName}`);
  } catch (e) { console.log(`${sport}: feed failed ${e.message}`); }
}
if (!items.length && prev.items) { console.log('Nothing fetched, keeping previous videos'); process.exit(0); }
items.sort((a, b) => new Date(b.published) - new Date(a.published));
writeFileSync(OUT, JSON.stringify({ updated: now.toISOString(), channels: ids, items }, null, 1));
console.log(`videos.json written: ${items.length} videos`);
