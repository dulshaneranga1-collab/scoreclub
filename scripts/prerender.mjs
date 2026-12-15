// Writes a plain-HTML summary of the latest news, results and tables into index.html,
// so search engines and AI crawlers can read the content without running JavaScript.
// The page's own script replaces this block as soon as it loads.
import { readFileSync, writeFileSync } from 'fs';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

const D = read('data.json') || { sports: [] };
const N = read('news.json') || { items: [] };
const NAMES = { 'sri-lanka': 'Cricket', cricket: 'Cricket', f1: 'Formula 1', 'premier-league': 'Premier League', 'champions-league': 'Champions League', 'la-liga': 'La Liga', 'serie-a': 'Serie A', bundesliga: 'Bundesliga', 'ligue-1': 'Ligue 1', nba: 'NBA', nfl: 'NFL', nhl: 'NHL', ufc: 'UFC' };

let out = '<section aria-label="Latest sports news"><h2>Latest sports news</h2><ul>';
for (const n of (N.items || []).slice(0, 12)) {
  out += `<li><h3>${esc(n.title)}</h3><p>${esc(NAMES[n.sport] || '')}${n.source ? ' · ' + esc(n.source) : ''}. ${esc(n.summary)}</p></li>`;
}
out += '</ul></section><section aria-label="Latest results"><h2>Latest scores and results</h2>';
for (const s of D.sports || []) {
  if (s.key === 'f1' && s.race && s.race.rows) {
    out += `<h3>Formula 1</h3><p>${esc(String(s.race.name).split(' · ')[0])}: ${s.race.rows.slice(0, 3).map((r, i) => `P${i + 1} ${esc(r[0])}`).join(', ')}.</p>`;
    continue;
  }
  const R = (s.results || []).slice(0, 5);
  if (!R.length) continue;
  out += `<h3>${esc(s.name || NAMES[s.key] || s.key)} results</h3><ul>`;
  for (const g of R) {
    if (s.kind === 'fight') out += `<li>${esc(g.h)} v ${esc(g.a)}${g.note ? ' · ' + esc(g.note) : ''}</li>`;
    else out += `<li>${esc(g.h)} ${esc(g.hs)} – ${esc(g.as)} ${esc(g.a)}${g.note ? ' · ' + esc(g.note) : ''}</li>`;
  }
  out += '</ul>';
  if (s.table && s.table.rows) out += `<p>${esc(s.name)} table leaders: ${s.table.rows.slice(0, 4).map((r, i) => `${i + 1}. ${esc(r[0])} (${esc(r[4])} pts)`).join(', ')}.</p>`;
  if (s.standings && s.standings.groups) out += `<p>${esc(s.name)} standings: ${s.standings.groups.map(g => `${esc(g.name)} leader ${esc(g.rows[0][0])}`).join('; ')}.</p>`;
}
out += '</section>';

const html = readFileSync('index.html', 'utf8');
const a = '<!--ssr-->', b = '<!--/ssr-->';
const i = html.indexOf(a), j = html.indexOf(b);
if (i < 0 || j < i) { console.log('No prerender markers in index.html'); process.exit(0); }
const next = html.slice(0, i + a.length) + out + html.slice(j);
if (next !== html) { writeFileSync('index.html', next); console.log('Prerendered content updated'); }
else console.log('Prerendered content unchanged');
