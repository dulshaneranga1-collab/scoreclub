// ScoreClub social poster: pre-match hype, innings break / half-time, and results,
// drawn with social/post.html and posted to the Facebook Page and Instagram.
// Needs the GitHub secret META_PAGE_TOKEN (a Page access token). Without it, nothing is posted.
// DRY_RUN=1 renders the images into social/out/ without posting.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync, copyFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const GRAPH = 'https://graph.facebook.com/v27.0';
const TOKEN = process.env.META_PAGE_TOKEN || '';
const DRY = !!process.env.DRY_RUN;
const ONLY_PAGE = '1531953316668313', ONLY_IG = 'scoreclublive';
const DAILY_CAP = 30;               // well under Instagram's limit of API posts per 24 hours
const STATE = 'social/state.json';
const TZ = 5.5 * 3600e3;            // the site's data writes times in Colombo time
const now = +process.env.NOW_MS || Date.now();

const D = JSON.parse(readFileSync('data.json', 'utf8'));
const L = existsSync('live.json') ? JSON.parse(readFileSync('live.json', 'utf8')) : {};
const firstRun = !existsSync(STATE);
// social/extra.json: matches the score feed missed, added by hand ({"cricket":[...]} in live.json format)
if (existsSync('social/extra.json')) { const x = JSON.parse(readFileSync('social/extra.json', 'utf8')); L.cricket = [...(L.cricket || []), ...(x.cricket || [])]; }
const state = firstRun ? { seen: {}, day: '', count: 0 } : JSON.parse(readFileSync(STATE, 'utf8'));
const today = new Date(now + TZ).toISOString().slice(0, 10);
if (state.day !== today) { state.day = today; state.count = 0; }
// forget keys older than 4 days
for (const [k, t] of Object.entries(state.seen)) if (now - t > 4 * 864e5) delete state.seen[k];

const sport = k => (D.sports || []).find(s => s.key === k) || {};
const lc = s => String(s || '').toLowerCase();
const has = (list, n) => list.some(x => lc(n).includes(x));
let LOGO = {};
try { const m = readFileSync('index.html', 'utf8').match(/const LOGO=(\{.*?\}\});/s); if (m) LOGO = new Function('return ' + m[1])(); } catch {}

// "Wed 16 Dec, 2:00 PM", "Today, 11:30 PM", "Tomorrow, 1:00 AM" (Colombo time) -> UTC ms
const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function when(t, ref = D.updated) {
  const m = String(t || '').match(/(?:(Today|Tomorrow)|\w{3} (\d{1,2}) (\w{3}))(?:,\s*(\d{1,2}):(\d{2})\s*(AM|PM))?/);
  if (!m) return null;
  const r = new Date(new Date(ref || now).getTime() + TZ);
  let y = r.getUTCFullYear(), mo = r.getUTCMonth(), d = r.getUTCDate();
  if (m[1] === 'Tomorrow') d++;
  if (!m[1]) { d = +m[2]; mo = MON[m[3]]; if (mo < r.getUTCMonth() - 6) y++; if (mo > r.getUTCMonth() + 6) y--; }
  const h = m[4] ? (+m[4] % 12) + (m[6] === 'PM' ? 12 : 0) : 12;
  return Date.UTC(y, mo, d, h, m[5] ? +m[5] : 0) - TZ;
}

// ---- which games count as big ----
const NATIONS = ['sri lanka', 'india', 'australia', 'england', 'pakistan', 'south africa', 'new zealand', 'west indies', 'afghanistan', 'bangladesh'];
const LEAGUES = /indian premier league|\bipl\b|big bash|\bbbl\b|pakistan super league|\bpsl\b|sa20|ilt20|the hundred|lanka premier league|\blpl\b|caribbean premier league|\bcpl\b|world cup|champions trophy/i;
const nation = n => NATIONS.includes(lc(n).trim());
function bigCricket(m) {
  const all = `${m.h} ${m.a} ${m.comp}`;
  if (/sri lanka/i.test(`${m.h} ${m.a}`) && !/women|under-?19|u19|\b a\b/i.test(all)) return 1;    // Sri Lanka men
  if (/women|under-?19|u19/i.test(all) && !/world cup/i.test(m.comp)) return 0;
  if (nation(m.h) && nation(m.a)) return 2;
  return LEAGUES.test(m.comp) ? 3 : 0;
}
const CLUBS = ['arsenal', 'chelsea', 'liverpool', 'man city', 'manchester city', 'man united', 'manchester united', 'tottenham', 'spurs', 'newcastle', 'aston villa',
  'real madrid', 'barça', 'barcelona', 'atlético', 'atletico', 'atleti', 'bayern', 'dortmund', 'leverkusen', 'psg', 'paris saint', 'inter', 'milan', 'juventus', 'napoli', 'benfica', 'porto'];
const bigFootball = (key, h, a) => (key === 'premier-league' || key === 'champions-league') && (has(CLUBS, h) || has(CLUBS, a));
function topOf(key, name, n) {
  for (const g of sport(key).standings?.groups || []) {
    const i = g.rows.findIndex(r => lc(r[0]).endsWith(lc(name)));
    if (i > -1) return i < n;
  }
  return false;
}
const bigUS = (key, g) => key === 'nfl' ? !!g.tag : (topOf(key, g.h, 5) && topOf(key, g.a, 5));

// ---- helpers for the drawing ----
const BG = { cricket: ['p-cricket.jpg', 'p-cricket2.jpg', 'p-cball.jpg'], 'premier-league': ['p-pl.jpg'], 'champions-league': ['p-ucl.jpg'],
  nba: ['p-nba.jpg'], nfl: ['p-nfl.jpg', 'p-nflball.jpg'], nhl: ['p-nhl.jpg'], f1: ['p-f1.jpg', 'p-f1b.jpg'] };
const pick = (k, seed) => { const a = BG[k] || ['p-hero.jpg']; let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; return '../' + a[h % a.length]; };
const NBA_AB = { Hawks: 'atl', Celtics: 'bos', Nets: 'bkn', Hornets: 'cha', Bulls: 'chi', Cavaliers: 'cle', Mavericks: 'dal', Nuggets: 'den', Pistons: 'det', Warriors: 'gs', Rockets: 'hou', Pacers: 'ind',
  Clippers: 'lac', Lakers: 'lal', Grizzlies: 'mem', Heat: 'mia', Bucks: 'mil', Timberwolves: 'min', Pelicans: 'no', Knicks: 'ny', Thunder: 'okc', Magic: 'orl', '76ers': 'phi', Suns: 'phx', 'Trail Blazers': 'por', Kings: 'sac', Spurs: 'sa', Raptors: 'tor', Jazz: 'utah', Wizards: 'wsh' };
const crest = (k, n) => k === 'nba' && NBA_AB[n] ? `https://a.espncdn.com/i/teamlogos/nba/500/${NBA_AB[n]}.png` : (k === 'nba' || k === 'nfl' || k === 'nhl') ? LOGO[k]?.[n] : (L.crests || {})[n];
// CricketData crests come as 48 px thumbnails; ask for a large one so the crest and watermark stay sharp.
const hiRes = u => String(u).replace(/([?&])w=\d+/, '$1w=500');
const flag = n => { const f = lc(n).replace(/\s+women$/, '').trim().replace(/\s+/g, '-') + '.svg'; return existsSync(f) ? '../' + f : null; };
// Team colours for the team-colour design: [main, deep]. Unknown teams fall back to ScoreClub navy tones.
const COL = { 'sri lanka': ['#1d4fb8', '#0a1f5c'], india: ['#1f6fe0', '#f58220'], australia: ['#f6c700', '#00663a'], england: ['#c8102e', '#0b2341'], pakistan: ['#0f7a3a', '#013220'],
  'new zealand': ['#2b2b2b', '#050505'], 'south africa': ['#00804a', '#ffb81c'], 'west indies': ['#7b1c2e', '#3a0a14'], afghanistan: ['#0066b3', '#d32011'], bangladesh: ['#006a4e', '#f42a41'], ireland: ['#169b62', '#0b4d31'], zimbabwe: ['#d40000', '#1f7a1f'],
  arsenal: ['#ef0107', '#7a0004'], chelsea: ['#034694', '#011f45'], liverpool: ['#c8102e', '#5e0715'], 'man city': ['#6cabdd', '#1c2c5b'], 'man united': ['#da291c', '#5c0f09'], tottenham: ['#132257', '#060c24'], newcastle: ['#3a3a3a', '#0a0a0a'],
  'aston villa': ['#670e36', '#95bfe5'], brentford: ['#e30613', '#5a0207'], 'brighton hove': ['#0057b8', '#002a5c'], everton: ['#003399', '#001a4d'], fulham: ['#2a2a2a', '#cc0000'], bournemouth: ['#da291c', '#111111'], 'crystal palace': ['#1b458f', '#c4122e'],
  'leeds united': ['#ffcd00', '#1d428a'], sunderland: ['#eb172b', '#111111'], nottingham: ['#dd0000', '#5a0000'], 'hull city': ['#f5a12d', '#111111'], 'ipswich town': ['#0044a9', '#001f4d'], 'coventry city': ['#58c3ff', '#003a66'],
  'real madrid': ['#febe10', '#00529f'], 'barça': ['#a50044', '#004d98'], atleti: ['#cb3524', '#272e61'], bayern: ['#dc052d', '#0066b2'], dortmund: ['#fde100', '#111111'], psg: ['#004170', '#da291c'], inter: ['#0068a8', '#111111'], milan: ['#fb090b', '#111111'], juventus: ['#2b2b2b', '#050505'], napoli: ['#12a0d7', '#003c82'],
  lakers: ['#552583', '#fdb927'], celtics: ['#007a33', '#033d1c'], warriors: ['#1d428a', '#ffc72c'], knicks: ['#006bb6', '#f58426'], heat: ['#98002e', '#111111'], bulls: ['#ce1141', '#111111'], spurs: ['#8a8d8f', '#111111'], timberwolves: ['#0c2340', '#236192'], grizzlies: ['#5d76a9', '#12173f'],
  chiefs: ['#e31837', '#5c0a16'], bills: ['#00338d', '#c60c30'], '49ers': ['#aa0000', '#b3995d'], chargers: ['#0080c6', '#ffc20e'], packers: ['#203731', '#ffb612'], eagles: ['#004c54', '#a5acaf'], cowboys: ['#003594', '#869397'],
  // Big Bash League (also WBBL, via the "women" strip in colOf) and IPL franchises
  'adelaide strikers': ['#0084d6', '#00264d'], 'brisbane heat': ['#00a79d', '#003b49'], 'hobart hurricanes': ['#5c2d91', '#1f0d36'], 'melbourne renegades': ['#e4002b', '#3d000b'],
  'melbourne stars': ['#00a651', '#003d1f'], 'perth scorchers': ['#f47920', '#5a2400'], 'sydney sixers': ['#e5007e', '#4d0029'], 'sydney thunder': ['#8dc63f', '#1b3a0b'],
  'chennai super kings': ['#fdb913', '#0a3c7a'], 'mumbai indians': ['#004ba0', '#d1ab3e'], 'royal challengers bengaluru': ['#d1171b', '#111111'], 'kolkata knight riders': ['#3a225d', '#b3a123'],
  'sunrisers hyderabad': ['#ff822a', '#111111'], 'rajasthan royals': ['#ea1a85', '#254aa5'], 'delhi capitals': ['#17479e', '#ef1b23'], 'punjab kings': ['#ed1b24', '#4d0a0c'],
  'gujarat titans': ['#1b2133', '#c8a464'], 'lucknow super giants': ['#00a3e0', '#a72056'],
  oilers: ['#041e42', '#ff4c00'], kings: ['#111111', '#a2aaad'], 'maple leafs': ['#00205b', '#001033'], bruins: ['#fcb514', '#111111'], rangers: ['#0038a8', '#ce1126'] };
const colOf = n => COL[lc(n).replace(/\s+women$/, '').trim()];
const team = (k, n, extra = {}) => ({ name: n, ...(colOf(n) ? { col: colOf(n) } : {}), ...(k === 'cricket' && (flag(n) || crest(k, n)) ? { flag: flag(n) || hiRes(crest(k, n)) } : crest(k, n) ? { logo: hiRes(crest(k, n)) } : {}), ...extra });
const cs = s => { const m = String(s || '').match(/^(\d+\/\d+|\d+)(?:\s*\(([\d.]+)\))?/); return m ? { score: m[1], overs: m[2] ? `${m[2]} overs` : '' } : null; };
const TAGS = { cricket: '#Cricket #CricketLive', 'premier-league': '#PremierLeague #PL #Football', 'champions-league': '#UCL #ChampionsLeague #Football',
  nba: '#NBA #Basketball', nfl: '#NFL #Football', nhl: '#NHL #Hockey', f1: '#F1 #Formula1' };
const tagFor = (k, ...names) => [TAGS[k], ...names.map(n => '#' + String(n).replace(/[^A-Za-z0-9]/g, ''))].join(' ') + ' #ScoreClub';
const mins = ms => { const m = Math.max(5, Math.round(ms / 60e3 / 5) * 5); return m >= 60 ? '1 hour' : `${m} min`; };

const events = [];
const add = (key, prio, p, caption) => { if (!state.seen[key]) events.push({ key, prio, p, caption }); };
const PRE = 75 * 60e3;

// ---- pre-match from the schedule ----
for (const k of ['sri-lanka', 'cricket']) for (const g of sport(k).upcoming || []) {
  const t = when(g.t), pr = bigCricket(g); if (!t || !pr) continue;
  const left = t - now; if (left <= 0 || left > PRE) continue;
  const key = `pre:cricket:${[g.h, g.a].sort().join('|')}:${new Date(t).toISOString().slice(0, 10)}`;
  add(key, pr, { kind: 'pre', bg: pick('cricket', key), head: `Game on in <span>${mins(left)}</span>`, comp: g.comp, h: team('cricket', g.h), a: team('cricket', g.a), note: 'Who are you backing? Drop your prediction 👇' },
    `🏏 ${g.h} v ${g.a} starts in ${mins(left)}!\n${g.comp}\n\nWho are you backing? Drop your prediction below 👇\nLive scores on scoreclub.xyz\n\n${tagFor('cricket', g.h, g.a)}`);
}
for (const k of ['premier-league', 'champions-league', 'nba', 'nfl', 'nhl']) for (const g of sport(k).upcoming || []) {
  const t = when(g.t); if (!t) continue;
  const left = t - now; if (left <= 0 || left > PRE) continue;
  const big = k.includes('-') ? bigFootball(k, g.h, g.a) : bigUS(k, g); if (!big) continue;
  const name = sport(k).name || k, key = `pre:${k}:${g.h}|${g.a}:${new Date(t).toISOString().slice(0, 10)}`;
  const icon = { nba: '🏀', nfl: '🏈', nhl: '🏒' }[k] || '⚽';
  add(key, k.includes('-') ? 4 : 6, { kind: 'pre', bg: pick(k, key), head: `${k === 'nfl' || k === 'nba' || k === 'nhl' ? 'Tip-off' : 'Kick-off'} in <span>${mins(left)}</span>`.replace('Tip-off', k === 'nba' ? 'Tip-off' : k === 'nhl' ? 'Puck drop' : 'Kick-off'), comp: g.tag ? `${name} · ${g.tag}` : name, h: team(k, g.h), a: team(k, g.a), note: 'Who wins this one? Tell us below 👇' },
    `${icon} ${g.h} v ${g.a} in ${mins(left)}!\n${g.tag || name}\n\nWho wins this one? Tell us below 👇\nLive on scoreclub.xyz\n\n${tagFor(k, g.h, g.a)}`);
}
{ const f = sport('f1'), nx = f.next, t = nx && when(nx.t); if (t && t - now > 0 && t - now <= PRE) {
  const race = String(nx.name).split('·')[0].trim(), key = `pre:f1:${race}:${new Date(t).getUTCFullYear()}`;
  add(key, 2, { kind: 'pre', preLabel: 'RACE DAY', race, bg: pick('f1', key), head: `Lights out in <span>${mins(t - now)}</span>`, comp: nx.name, note: 'Who takes the win? Drop your podium 👇' },
    `🏎️ Lights out in ${mins(t - now)}: the ${race}!\n\nWho takes the win? Drop your podium below 👇\nLive results on scoreclub.xyz\n\n${tagFor('f1', race)}`);
} }

// ---- live: innings break, half-time, results ----
const maxOv = c => /t20|hundred/i.test(c) ? 20 : /odi|one-day|50/i.test(c) ? 50 : 0;
for (const m of L.cricket || []) {
  const pr = bigCricket(m); if (!pr || /test|first-class|4-day/i.test(m.comp)) continue;
  const id = `${[m.h, m.a].sort().join('|')}:${today}`;
  const H = cs(m.hs), A = cs(m.as);
  if (m.st === 'live' && (!!H !== !!A || /innings break/i.test(m.note))) {
    const [bat, bowl, s] = H && !A ? [m.h, m.a, H] : [m.a, m.h, A]; if (!s) continue;
    const [r, w] = s.score.split('/').map(Number), ov = parseFloat(s.overs) || 0, mx = maxOv(m.comp);
    if (!(w >= 10 || (mx && ov >= mx) || /innings break/i.test(m.note))) continue;
    const tgt = r + 1, key = `brk:cricket:${id}`;
    add(key, pr, { kind: 'brk', bg: pick('cricket', key), head: `Target <span>${tgt}</span>`, comp: m.comp,
      h: team('cricket', bat, { score: s.score, overs: s.overs }), a: team('cricket', bowl, { score: 'Yet to bat' }), note: `${bowl} need <b>${tgt} to win</b>. Can ${bat} defend it?` },
      `🏏 Innings break: ${bat} post ${s.score}${s.overs ? ` in ${s.overs}` : ''}.\n${bowl} need ${tgt} to win. Can ${bat} defend it?\n\nFollow the chase live on scoreclub.xyz\n\n${tagFor('cricket', bat, bowl)}`);
  }
  // Missed the break (runs can be ~45 min apart): still post the target early in the chase.
  if (m.st === 'live' && H && A && !/&/.test(`${m.hs}${m.as}`)) {
    const mx = maxOv(m.comp), oh = parseFloat(H.overs) || 0, oa = parseFloat(A.overs) || 0;
    const [bat, bs, chase, cs2, co] = oh >= oa ? [m.h, H, m.a, A, oa] : [m.a, A, m.h, H, oh];
    const first = +bs.score.split('/')[0], [bw] = [+bs.score.split('/')[1]], fo = Math.max(oh, oa);
    if (mx && co > 0 && co <= mx * 0.25 && (bw >= 10 || fo >= mx)) {
      const tgt = first + 1, key = `brk:cricket:${id}`;
      add(key, pr, { kind: 'brk', breakLabel: 'THE CHASE IS ON', bg: pick('cricket', key), head: `Target <span>${tgt}</span>`, comp: m.comp,
        h: team('cricket', bat, { score: bs.score, overs: bs.overs }), a: team('cricket', chase, { score: cs2.score, overs: cs2.overs }), note: `${chase} chasing <b>${tgt}</b>. Can ${bat} defend it?` },
        `🏏 ${bat} posted ${bs.score}. ${chase} need ${tgt} to win and the chase is under way (${cs2.score}${cs2.overs ? `, ${cs2.overs}` : ''}).\n\nFollow it live on scoreclub.xyz\n\n${tagFor('cricket', bat, chase)}`);
    }
  }
  if (m.st === 'done' && m.note) {
    const key = `ft:cricket:${id}`, win = (m.note.match(/^(.+?) won\b/) || [])[1];
    add(key, pr, { kind: 'ft', venue: m.venue, bg: pick('cricket', key), head: win ? `${win} <span>win!</span>` : 'Full <span>time</span>', comp: m.comp,
      h: team('cricket', m.h, H || {}), a: team('cricket', m.a, A || {}), hw: win ? win === m.h : undefined, aw: win ? win === m.a : undefined, note: m.note.replace(/by (.+)$/, 'by <b>$1</b>') },
      `🏏 ${m.note}!\n${m.h} ${m.hs || ''} · ${m.a} ${m.as || ''}\n${m.comp}\n\nFull scorecard on scoreclub.xyz\n\n${tagFor('cricket', m.h, m.a)}`);
  }
}
for (const m of L.football || []) {
  if (!bigFootball(m.key, m.h, m.a)) continue;
  const name = sport(m.key).name || m.key, id = `${m.key}:${m.h}|${m.a}:${String(m.utc).slice(0, 10)}`;
  const H = team(m.key, m.h, { score: String(m.hs) }), A = team(m.key, m.a, { score: String(m.as) });
  if (m.t === 'Half-time') {
    const key = `brk:${id}`;
    add(key, 4, { kind: 'brk', breakLabel: 'HALF-TIME', bg: pick(m.key, key), head: `${m.hs}–${m.as} at <span>the break</span>`, comp: name, h: H, a: A, note: m.hs === m.as ? 'All to play for in the second half.' : `${m.hs > m.as ? m.h : m.a} lead at the break.` },
      `⚽ HT: ${m.h} ${m.hs}–${m.as} ${m.a}\n${name}\n\nSecond half coming up. Live on scoreclub.xyz\n\n${tagFor(m.key, m.h, m.a)}`);
  }
  if (m.st === 'done') {
    const key = `ft:${id}`, w = m.hs > m.as ? m.h : m.as > m.hs ? m.a : '';
    add(key, 4, { kind: 'ft', ftLabel: 'FULL TIME', bg: pick(m.key, key), head: w ? `${w} <span>win!</span>` : `Honours <span>even</span>`, comp: name, h: H, a: A, hw: w ? w === m.h : undefined, aw: w ? w === m.a : undefined, note: `${m.h} <b>${m.hs}–${m.as}</b> ${m.a}` },
      `⚽ FT: ${m.h} ${m.hs}–${m.as} ${m.a}\n${name}\n\nAll the results and tables on scoreclub.xyz\n\n${tagFor(m.key, m.h, m.a)}`);
  }
}
// US results arrive with the twice-daily update
for (const k of ['nba', 'nfl', 'nhl']) for (const g of sport(k).results || []) {
  const t = when(g.t); if (!t || now - t > 14 * 3600e3 || !bigUS(k, g)) continue;
  const key = `ft:${k}:${g.h}|${g.a}:${new Date(t).toISOString().slice(0, 10)}`, w = g.hs > g.as ? g.h : g.a, l = w === g.h ? g.a : g.h;
  const icon = { nba: '🏀', nfl: '🏈', nhl: '🏒' }[k], name = sport(k).name || k.toUpperCase();
  add(key, 6, { kind: 'ft', ftLabel: 'FINAL', bg: pick(k, key), head: `${w} <span>win!</span>`, comp: g.tag ? `${name} · ${g.tag}` : name,
    h: team(k, g.h, { score: String(g.hs) }), a: team(k, g.a, { score: String(g.as) }), hw: w === g.h, aw: w === g.a, note: `${w} beat ${l} <b>${Math.max(g.hs, g.as)}–${Math.min(g.hs, g.as)}</b>.` },
    `${icon} Final: ${g.h} ${g.hs}–${g.as} ${g.a}\n${g.tag || name}\n\nScores and standings on scoreclub.xyz\n\n${tagFor(k, g.h, g.a)}`);
}
{ const r = sport('f1').race, t = r && when(r.t); if (r?.rows?.length && t && now - t < 36 * 3600e3) {
  const race = String(r.name).split('·')[0].trim(), key = `ft:f1:${r.id || race}`, w = r.rows[0];
  add(key, 2, { kind: 'ft', ftLabel: 'RACE RESULT', race, bg: pick('f1', key), head: `${String(w[0]).split(' ').pop()} <span>wins!</span>`, comp: r.name, rows: r.rows.slice(0, 3), note: `${w[0]} wins the ${race}.` },
    `🏁 ${w[0]} wins the ${race}!\n🥇 ${r.rows[0][0]} (${r.rows[0][1]})\n🥈 ${r.rows[1]?.[0]} (${r.rows[1]?.[1]})\n🥉 ${r.rows[2]?.[0]} (${r.rows[2]?.[1]})\n\nFull results on scoreclub.xyz\n\n${tagFor('f1', race)}`);
} }

// ---- big news stories flagged by the hourly news job ("social": true) ----
{ const N = existsSync('news.json') ? JSON.parse(readFileSync('news.json', 'utf8')).items || [] : [];
  const posted = Object.keys(state.seen).filter(k => k.startsWith('news:') && now - state.seen[k] < 864e5).length;
  let room = Math.max(0, 8 - posted);
  for (const n of N) {
    if (!n.social || !room) continue;
    const key = 'news:' + lc(n.title).replace(/[^a-z0-9]+/g, '-').slice(0, 60);
    if (state.seen[key]) continue;
    const k = n.sport === 'sri-lanka' ? 'cricket' : n.sport, name = (sport(n.sport).name || '').replace(/^Sri Lanka$/, 'Cricket');
    const icon = { cricket: '🏏', 'sri-lanka': '🏏', nba: '🏀', nfl: '🏈', nhl: '🏒', f1: '🏎️', ufc: '🥊' }[n.sport] || '⚽';
    const facts = (n.facts || []).slice(0, 3);
    room--;
    add(key, 5, { kind: 'news', sk: k, label: n.label || 'NEWS', race: (n.teams || []).join(' '), names: n.teams || [], bg: pick(k, key), head: n.headline || n.title, comp: n.title, facts, note: '' },
      `${icon} ${n.title}\n\n${n.summary}\n${facts.map(f => '▪️ ' + f.replace(/<[^>]+>/g, '')).join('\n')}\n\nMore on scoreclub.xyz\n\n${tagFor(k, ...(n.tags || []))}`);
  }
}

// ---- Facebook / Instagram publishing ----
async function gfetch(path, opts = {}) {
  for (let t = 1; ; t++) {
    const r = await fetch(GRAPH + path, { ...opts, signal: AbortSignal.timeout(60000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && !j.error) return j;
    const temp = j.error?.is_transient || [1, 2, 4, 17, 341].includes(j.error?.code) || /unexpected|retry|temporar/i.test(j.error?.message || '') || r.status >= 500;
    if (!temp || t >= 4) throw new Error(`${path.split('?')[0]}: ${j.error?.message || r.status} (code ${j.error?.code ?? '-'})`);
    console.log(`Facebook busy (${j.error?.message || r.status}), retrying in ${t * 15}s`);
    await new Promise(res => setTimeout(res, t * 15000));
  }
}
let me = null;
async function publish(jpg, caption, key) {
  me ||= await gfetch(`/me?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(TOKEN)}`);
  // Safety lock: only ever post to the ScoreClub Page and @scoreclublive, whatever token is supplied.
  if (me.id !== ONLY_PAGE) throw new Error('token is for another Page');
  if (me.instagram_business_account && me.instagram_business_account.username !== ONLY_IG) delete me.instagram_business_account;
  const fd = new FormData();
  fd.append('source', new Blob([jpg], { type: 'image/jpeg' }), 'post.jpg');
  fd.append('message', caption); fd.append('access_token', TOKEN);
  const fb = await gfetch(`/${me.id}/photos`, { method: 'POST', body: fd });
  console.log('Facebook posted', key, fb.post_id || fb.id);
  state.count++;
  const ig = me.instagram_business_account?.id;
  const out = { fb: fb.post_id || fb.id };
  if (!ig) { console.log('No Instagram account linked to the Page yet, Facebook only'); return out; }
  try {
    const img = await gfetch(`/${fb.id}?fields=images&access_token=${encodeURIComponent(TOKEN)}`);
    const url = (img.images || []).sort((a, b) => b.width - a.width)[0]?.source;
    const c = await gfetch(`/${ig}/media`, { method: 'POST', body: new URLSearchParams({ image_url: url, caption, access_token: TOKEN }) });
    for (let i = 0; i < 12; i++) {
      const st = await gfetch(`/${c.id}?fields=status_code&access_token=${encodeURIComponent(TOKEN)}`);
      if (st.status_code === 'FINISHED') break;
      if (st.status_code === 'ERROR') throw new Error('Instagram could not process the image');
      await new Promise(r => setTimeout(r, 5000));
    }
    const p2 = await gfetch(`/${ig}/media_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: c.id, access_token: TOKEN }) });
    console.log('Instagram posted', key, p2.id);
    out.ig = p2.id;
  } catch (e) { console.log('Instagram failed for', key, '-', e.message, '(Facebook post is up)'); }
  return out;
}

// ---- Review queue: posts are drafted into social/queue and only published after the reviewer approves them ----
// The reviewer (Anthony) writes social/review.json: { "<key>": { "ok": true|false, "note": "...", "by": "...", "at": "ISO time" } }.
const REVIEW = !process.env.NO_REVIEW, QDIR = 'social/queue';
const safe = k => k.replace(/[^\w-]+/g, '_');
const EXPIRE = { pre: 80, brk: 70, ft: 12 * 60, news: 12 * 60 };
{
  const review = existsSync('social/review.json') ? JSON.parse(readFileSync('social/review.json', 'utf8')) : {};
  const metas = existsSync(QDIR) ? readdirSync(QDIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`${QDIR}/${f}`, 'utf8'))) : [];
  const drop = m => { for (const x of ['.json', '.jpg']) { try { unlinkSync(`${QDIR}/${safe(m.key)}${x}`); } catch {} } };
  // Keep a copy of each published post (image + caption) in social/posted for the control room, newest 40 only.
  const PDIR = 'social/posted';
  const keep = (m, ids = {}) => { try {
    mkdirSync(PDIR, { recursive: true });
    copyFileSync(`${QDIR}/${safe(m.key)}.jpg`, `${PDIR}/${safe(m.key)}.jpg`);
    writeFileSync(`${PDIR}/${safe(m.key)}.json`, JSON.stringify({ key: m.key, kind: m.kind, caption: m.caption, published: new Date(now).toISOString(), ...ids }, null, 1));
    const old = readdirSync(PDIR).filter(f => f.endsWith('.json')).map(f => ({ f, t: Date.parse(JSON.parse(readFileSync(`${PDIR}/${f}`, 'utf8')).published) || 0 })).sort((a, b) => b.t - a.t).slice(40);
    for (const o of old) for (const x of ['.json', '.jpg']) { try { unlinkSync(`${PDIR}/${o.f.replace(/\.json$/, x)}`); } catch {} }
  } catch (e) { console.log('Could not keep a copy of', m.key, '-', e.message); } };
  for (const m of metas) {
    const r = review[m.key];
    if (r && r.ok === false) { console.log('Rejected by reviewer:', m.key, '-', r.note || ''); drop(m); continue; }
    if (now > Date.parse(m.expires)) { console.log('Expired before approval:', m.key); drop(m); continue; }
    if (!r || r.ok !== true) { console.log('Waiting for review:', m.key); continue; }
    if (DRY || !TOKEN) continue;
    if (state.count >= DAILY_CAP) { console.log('Daily cap reached, holding', m.key); continue; }
    try { const ids = await publish(readFileSync(`${QDIR}/${safe(m.key)}.jpg`), m.caption, m.key); keep(m, ids); drop(m); state.published = { ...(state.published || {}), [m.key]: now }; }
    catch (e) { m.tries = (m.tries || 0) + 1; console.log('Publish failed for', m.key, '-', e.message); if (m.tries >= 3) drop(m); else writeFileSync(`${QDIR}/${safe(m.key)}.json`, JSON.stringify(m, null, 1)); }
  }
}

// ---- first run, or no token: remember what is out there without posting it ----
const save = () => { mkdirSync('social', { recursive: true }); writeFileSync(STATE, JSON.stringify(state, null, 1)); };
if (firstRun || (!TOKEN && !DRY)) {
  events.forEach(e => state.seen[e.key] = now); save();
  console.log(firstRun ? `First run: noted ${events.length} current events, posting from the next one.` : `No META_PAGE_TOKEN: noted ${events.length} events without posting.`);
  process.exit(0);
}
if (!events.length) { save(); console.log('No social posts due'); process.exit(0); }
events.sort((a, b) => a.prio - b.prio);

// ---- fresh free-licence photos from Wikimedia Commons ----
const Q = { cricket: ['cricket stadium', 'cricket match floodlights', 'Twenty20 cricket match', 'One Day International cricket match', 'cricket ground crowd', 'cricket batsman shot'],
  'premier-league': ['Premier League match stadium', 'football stadium England crowd', 'Premier League football match'], 'champions-league': ['UEFA Champions League match', 'football stadium night match', 'European football stadium crowd'],
  nba: ['NBA arena interior basketball court', 'basketball arena interior crowd NBA'], nfl: ['NFL game stadium', 'American football game stadium'], nhl: ['NHL ice hockey game', 'ice hockey arena game'], f1: ['Formula One car Grand Prix', 'Formula 1 race cars track'] };
const VENUE = {
  'sri lanka': ['R. Premadasa Stadium', 'Pallekele International Cricket Stadium', 'Galle International Stadium'], india: ['Wankhede Stadium', 'Eden Gardens', 'Narendra Modi Stadium', 'M. Chinnaswamy Stadium'],
  australia: ['Melbourne Cricket Ground', 'Sydney Cricket Ground', 'Adelaide Oval', 'Perth Stadium'], england: ["Lord's Cricket Ground", 'The Oval cricket', 'Edgbaston Cricket Ground', 'Headingley cricket'],
  pakistan: ['Gaddafi Stadium', 'National Stadium Karachi', 'Rawalpindi Cricket Stadium'], 'new zealand': ['Eden Park cricket', 'Basin Reserve', 'Hagley Oval'], 'south africa': ['Wanderers Stadium', 'Newlands Cricket Ground', 'Kingsmead'],
  'west indies': ['Kensington Oval', "Queen's Park Oval"], bangladesh: ['Sher-e-Bangla National Cricket Stadium'], afghanistan: ['Sharjah Cricket Stadium'],
  'mumbai indians': ['Wankhede Stadium'], 'chennai super kings': ['M. A. Chidambaram Stadium'], 'kolkata knight riders': ['Eden Gardens'], 'royal challengers': ['M. Chinnaswamy Stadium'],
  'delhi capitals': ['Arun Jaitley Stadium'], 'sunrisers hyderabad': ['Rajiv Gandhi International Cricket Stadium'], 'rajasthan royals': ['Sawai Mansingh Stadium'], 'punjab kings': ['Punjab Cricket Association Stadium'],
  'gujarat titans': ['Narendra Modi Stadium'], 'lucknow super giants': ['Ekana Cricket Stadium'],
  lakers: ['Crypto.com Arena basketball'], celtics: ['TD Garden basketball'], warriors: ['Chase Center basketball'], knicks: ['Madison Square Garden basketball'], nets: ['Barclays Center basketball'], bulls: ['United Center basketball'],
  heat: ['Kaseya Center basketball'], bucks: ['Fiserv Forum'], nuggets: ['Ball Arena basketball'], suns: ['Footprint Center'], mavericks: ['American Airlines Center basketball'], thunder: ['Paycom Center'], cavaliers: ['Rocket Mortgage FieldHouse'],
  '76ers': ['Wells Fargo Center basketball'], timberwolves: ['Target Center basketball'], grizzlies: ['FedExForum'], clippers: ['Intuit Dome'], raptors: ['Scotiabank Arena basketball'], spurs: ['Frost Bank Center'], rockets: ['Toyota Center Houston basketball'],
  pacers: ['Gainbridge Fieldhouse'], magic: ['Kia Center Orlando'], hawks: ['State Farm Arena basketball'], kings: ['Golden 1 Center'], pelicans: ['Smoothie King Center'], jazz: ['Delta Center basketball'], pistons: ['Little Caesars Arena basketball'], wizards: ['Capital One Arena basketball'],
  arsenal: ['Emirates Stadium'], chelsea: ['Stamford Bridge stadium'], liverpool: ['Anfield'], 'man city': ['City of Manchester Stadium'], 'manchester city': ['City of Manchester Stadium'], 'man united': ['Old Trafford football'], 'manchester united': ['Old Trafford football'],
  tottenham: ['Tottenham Hotspur Stadium'], newcastle: ["St James' Park"], 'aston villa': ['Villa Park'], 'real madrid': ['Estadio Santiago Bernabéu', 'Santiago Bernabéu Stadium'], 'barça': ['Camp Nou'], barcelona: ['Camp Nou'],
  'atlético': ['Metropolitano Stadium'], 'atleti': ['Metropolitano Stadium'], bayern: ['Allianz Arena'], dortmund: ['Westfalenstadion'], leverkusen: ['BayArena'], psg: ['Parc des Princes'], 'paris saint': ['Parc des Princes'],
  inter: ['San Siro'], milan: ['San Siro'], juventus: ['Juventus Stadium'], napoli: ['Stadio Diego Armando Maradona'], benfica: ['Estádio da Luz'], porto: ['Estádio do Dragão'] };
const venueQs = names => names.flatMap(n => { if (/grand prix/i.test(n)) return [n + ' Formula One']; if (!n) return []; const k = Object.keys(VENUE).find(x => lc(n).replace(/\s+women$/, '') === x || lc(n).includes(x)); return k ? VENUE[k] : []; });
const NEG = ' -women -womens -futsal -youth -junior -academy -training -amateur -beach -indoor';
const OKLIC = /^(cc0|public domain|cc by(-sa)? [\d.]+)/i, BAD = /logo|map|svg|diagram|portrait|signature|statue|ticket|women|futsal|youth|junior|\bu-?\d\d\b|academy|training|wbbl|wpl|plaque|interior of|construction|museum|\b1[89]\d\d\b|\b19[0-8]\d\b/i;
const POSED = /pose|posing|portrait|meets?|visit|honou?r|ceremony|signing|award|army|navy|air force|military|soldier|sgt\b|airm[ae]n|marine|veteran|headshot|selfie|press conference|interview|warm[- ]?up|training/i;
const SCENE = /stadium|arena|ground|oval|park|field|centre|center|circuit|grand prix|race|game|match|crowd|\bvs?\b|\bv\b|final|league|cup|cricket|football|basketball|hockey|panorama|view|night|aerial|interior|stand|pitch/i;
const strip = h => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
state.used ||= [];
async function photo(k, seed, names = [], venue = '') {
  const vq = [...(venue ? [venue] : []), ...venueQs(names)]; const qs = [...vq, ...(Q[k] || Q.cricket)]; let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < qs.length; i++) {
    const q = i < vq.length ? vq[i] : qs[vq.length + (h + i) % (qs.length - vq.length)];
    try {
      const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${q}${NEG} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '40',
        prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1600' });
      const r = await fetch(u, { headers: { 'User-Agent': 'ScoreClubBot/1.0 (https://scoreclub.xyz; scoreclubhelp@gmail.com)' }, signal: AbortSignal.timeout(20000) });
      const pages = Object.values((await r.json()).query?.pages || {});
      const ok = pages.map(p => ({ t: p.title, i: p.imageinfo?.[0] })).filter(({ t, i }) => i && i.width >= 1400 && i.width > i.height * 1.15 && !BAD.test(t)
        && OKLIC.test(i.extmetadata?.LicenseShortName?.value || '') && !state.used.includes(t) && /\.jpe?g$/i.test(t) && SCENE.test(t) && !POSED.test(t) && !POSED.test(strip(i.extmetadata?.ImageDescription?.value).slice(0, 300)));
      if (!ok.length) continue;
      const c = ok[h % ok.length], m = c.i.extmetadata;
      state.used = [c.t, ...state.used].slice(0, 300);
      const by = strip(m.Artist?.value).slice(0, 60) || 'Wikimedia Commons';
      console.log('Photo:', c.t, '|', m.LicenseShortName.value);
      return { url: c.i.thumburl || c.i.url, credit: `${by} · ${m.LicenseShortName.value}`, caption: `📷 ${by}, ${m.LicenseShortName.value}, via Wikimedia Commons` };
    } catch (e) { console.log('Photo search failed:', e.message); }
  }
  return null;
}
const sportOf = key => key.split(':')[1];
// Live photo search is off until the hand-checked photo set (social/photos.json) is in place.
// Action photos from Pexels (free licence, commercial use allowed) when the PEXELS_KEY secret is set.
const PEXELS = process.env.PEXELS_KEY;
const PQ = { cricket: ['cricket match batsman', 'cricket bowler action', 'cricket match stadium crowd'], 'premier-league': ['football match action', 'soccer players match stadium'], 'champions-league': ['soccer match night stadium', 'football match action'],
  nba: ['basketball game action', 'basketball dunk game'], nfl: ['american football game action'], nhl: ['ice hockey game action'], f1: ['formula 1 race car track'], ufc: ['mma fight cage'] };
async function pexelsPhoto(k, seed) {
  if (!PEXELS) return null;
  const qs = PQ[k] || PQ.cricket; let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  try {
    const r = await fetch(`https://api.pexels.com/v1/search?${new URLSearchParams({ query: qs[h % qs.length], orientation: 'landscape', per_page: '40' })}`, { headers: { Authorization: PEXELS }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const ph = ((await r.json()).photos || []).filter(p => p.width >= 1600 && !(state.used || []).includes('pexels:' + p.id));
    if (!ph.length) return null;
    const c = ph[h % ph.length]; state.used = ['pexels:' + c.id, ...(state.used || [])].slice(0, 300);
    return { url: c.src.large2x || c.src.large, credit: `${c.photographer} · Pexels`, caption: `📷 ${c.photographer} on Pexels` };
  } catch (e) { console.log('Pexels skipped:', e.message); return null; }
}
const PH = existsSync('social/photos.json') ? JSON.parse(readFileSync('social/photos.json', 'utf8')) : null;
// Only photos a person has checked (social/photos.json). Venue first, then the home team's ground, then the sport's pool.
function curatedPhoto(k, seed, names = [], venue = '') {
  if (!PH) return null;
  let pool = [];
  const vk = venue && Object.entries(PH.venueNames).find(([n]) => lc(venue).includes(n));
  if (vk) pool = PH.venue[vk[1]] || [];
  for (const n of names) { if (pool.length) break; const t = Object.keys(PH.team).find(x => lc(n).replace(/\s+women$/, '') === x || lc(n).includes(x)); if (t) pool = PH.team[t].flatMap(v => PH.venue[v] || []); }
  if (!pool.length) pool = PH.sport[k] || [];
  if (!pool.length) return null;
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const fresh = pool.filter(p => !(state.used || []).includes(p.title)), c = (fresh.length ? fresh : pool)[h % (fresh.length || pool.length)];
  state.used = [c.title, ...(state.used || [])].slice(0, 300);
  return { url: c.url, credit: c.credit, caption: `📷 ${c.credit.replace(' · ', ', ')}, via Wikimedia Commons` };
}
// Download an image ourselves and embed it, so the drawing never depends on a remote site letting the browser load it.
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 ScoreClubBot/1.0 (https://scoreclub.xyz)', Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8' };
async function inline(url) {
  if (!url || url.startsWith('data:') || url.startsWith('../')) return url;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !type.startsWith('image/')) throw new Error(`${r.status} ${type}`);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length < 200) throw new Error('empty');
    return `data:${type};base64,${b.toString('base64')}`;
  } catch (e) { console.log('Image failed', url.slice(0, 80), e.message); return null; }
}
// Synthetic events for the preview workflow only (DRY_RUN + TEST_EVENTS)
if (DRY && process.env.TEST_EVENTS) {
  events.push({ key: 'pre:nba:test', prio: 9, p: { kind: 'pre', bg: pick('nba', 'x'), head: 'Tip-off in <span>45 min</span>', comp: 'NBA', h: team('nba', 'Lakers'), a: team('nba', 'Celtics'), note: 'Who wins this one? Tell us below 👇' }, caption: 'test' },
    { key: 'ft:nhl:test', prio: 9, p: { kind: 'ft', ftLabel: 'FINAL', bg: pick('nhl', 'x'), head: 'Oilers <span>win!</span>', comp: 'NHL', h: team('nhl', 'Oilers', { score: '4' }), a: team('nhl', 'Kings', { score: '2' }), hw: true, aw: false, note: 'Sample' }, caption: 'test' },
    { key: 'pre:nfl:test', prio: 9, p: { kind: 'pre', bg: pick('nfl', 'x'), head: 'Kick-off in <span>30 min</span>', comp: 'NFL', h: team('nfl', 'Chiefs'), a: team('nfl', 'Bills'), note: 'Sample' }, caption: 'test' },
    { key: 'pre:premier-league:test', prio: 9, p: { kind: 'pre', bg: pick('premier-league', 'x'), head: 'Kick-off in <span>30 min</span>', comp: 'Premier League', h: team('premier-league', 'Arsenal'), a: team('premier-league', 'Chelsea'), note: 'Sample' }, caption: 'test' });
}

// ---- draw ----
let pw; try { pw = await import('playwright-core'); } catch { execSync('npm i --no-save --silent playwright-core@1', { stdio: 'inherit' }); pw = await import('playwright-core'); }
const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
const browser = await pw.chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await page.goto('file://' + resolve('social/post.html'));

for (const e of events) {
  if (state.count >= DAILY_CAP && e.prio > 1) { console.log('Daily cap reached, skipping', e.key); state.seen[e.key] = now; continue; }
  const sk = e.key.startsWith('news:') ? (e.p.sk || 'cricket') : sportOf(e.key);
  if (process.env.DESIGN !== 'photo' && e.p.h && e.p.a) e.p.design = 'teams';
  const ph = (DRY && process.env.LOCAL_PHOTOS) || e.p.design === 'teams' ? null : (await pexelsPhoto(sk, e.key)) || (PH ? curatedPhoto(e.key.startsWith('news:') ? (e.p.sk || 'cricket') : sportOf(e.key), e.key, [e.p.h?.name, ...(e.p.names || []), e.key.startsWith('news:') ? '' : e.p.race].filter(Boolean), e.p.venue) : process.env.LIVE_PHOTO_SEARCH ? await photo(e.key.startsWith('news:') ? (e.p.sk || 'cricket') : sportOf(e.key), e.key, [e.p.h?.name, e.p.a?.name, ...(e.p.names || []), e.key.startsWith('news:') ? '' : e.p.race].filter(Boolean), e.p.venue) : null);
  const bgData = ph && await inline(ph.url);
  if (bgData) { e.p.bg = bgData; e.p.credit = ph.credit; e.caption = e.caption.replace(/\n\n(#[^\n]*)$/, `\n\n${ph.caption}\n\n$1`); }
  for (const t of [e.p.h, e.p.a]) if (t?.logo) { const d = await inline(t.logo); if (d) t.logo = d; else delete t.logo; }
  for (const t of [e.p.h, e.p.a]) if (/^https?:/.test(t?.flag || '')) { const d = await inline(t.flag); if (d) t.flag = d; else delete t.flag; }
  await page.evaluate(p => window.draw(p), e.p);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; }))]));
  await page.waitForTimeout(300);
  // Never publish a broken image: a logo that failed becomes the letter badge; anything else broken skips the post.
  const broken = await page.evaluate(() => {
    // Only images that are meant to show count: the team-colour design leaves #bg and missing crests empty and hidden.
    const shown = i => i.getAttribute('src') && getComputedStyle(i).display !== 'none';
    const bad = [...document.images].filter(i => shown(i) && !(i.complete && i.naturalWidth > 0));
    for (const i of bad) if (i.closest('.b')) { const n = i.closest('.tm').querySelector('.n').textContent.trim(); i.closest('.b').textContent = n.split(/\s+/).length > 1 ? n.split(/\s+/).map(w => w[0]).join('').slice(0, 3) : n.slice(0, 3).toUpperCase(); }
    return [...document.images].filter(i => shown(i) && !(i.complete && i.naturalWidth > 0)).map(i => i.id || i.className || 'img');
  });
  if (broken.length) { console.log('Skipping', e.key, '- image did not load:', broken.join(', ')); state.fail ||= {}; state.fail[e.key] = (state.fail[e.key] || 0) + 1; if (state.fail[e.key] >= 3) state.seen[e.key] = now; continue; }
  const jpg = await page.screenshot({ type: 'jpeg', quality: 88 });
  state.fail ||= {};
  if (DRY) state.seen[e.key] = now;
  if (DRY) { mkdirSync('social/out', { recursive: true }); writeFileSync(`social/out/${e.key.replace(/[^\w-]+/g, '_')}.jpg`, jpg); console.log('Drew', e.key); continue; }
  if (REVIEW) {
    mkdirSync(QDIR, { recursive: true });
    const kind = e.key.split(':')[0];
    const meta = { key: e.key, kind, caption: e.caption, drafted: new Date(now).toISOString(), expires: new Date(now + (EXPIRE[kind] || 60) * 60e3).toISOString(),
      facts: { head: String(e.p.head || '').replace(/<[^>]+>/g, ''), comp: e.p.comp, h: e.p.h ? { name: e.p.h.name, score: e.p.h.score, overs: e.p.h.overs } : undefined, a: e.p.a ? { name: e.p.a.name, score: e.p.a.score, overs: e.p.a.overs } : undefined, note: String(e.p.note || '').replace(/<[^>]+>/g, ''), facts: e.p.facts, photo: e.p.credit || 'site photo' } };
    writeFileSync(`${QDIR}/${safe(e.key)}.jpg`, jpg);
    writeFileSync(`${QDIR}/${safe(e.key)}.json`, JSON.stringify(meta, null, 1));
    state.seen[e.key] = now; delete state.fail[e.key];
    console.log('Drafted for review:', e.key);
    continue;
  }
  try { await publish(jpg, e.caption, e.key); state.seen[e.key] = now; delete state.fail[e.key]; }
  catch (err) {
    console.log('Post failed for', e.key, '-', err.message);
    if (!state.seen[e.key]) { state.fail[e.key] = (state.fail[e.key] || 0) + 1; if (state.fail[e.key] >= 3) { state.seen[e.key] = now; console.log('Giving up on', e.key); } }
  }
}
await browser.close();
save();
