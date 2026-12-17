// Builds plain HTML pages with their own URLs, so readers, search engines and ad reviewers
// can open each part of ScoreClub without running the app:
//   /about/ /privacy/ /terms/ /cookies/ /faq/ /advertise/ /contact/   (text from PAGES in index.html)
//   /<sport>/                 results, fixtures, tables and stories for each sport (data.json, news.json)
//   /news/  /news/<story>/    every news story, kept after it leaves the front page (news/index.json)
//   /features/ /features/<slug>/  long-form features (features.json)
// It also refreshes sitemap.xml and the plain links block in index.html between <!--links--> markers.
// Run from the repository root: node scripts/pages.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';

const SITE = 'https://scoreclub.xyz';
const AD_CLIENT = 'ca-pub-3755113564408611';
// Cloudflare Web Analytics site token (cookieless visitor stats). Keep in step with index.html. Empty = off.
const CF_TOKEN = 'e463e9632b01492f8970bc845979374a';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const strip = s => String(s ?? '').replace(/<[^>]*>/g, '');
const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const slug = s => strip(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
let written = 0;
function put(file, html) {
  const dir = file.replace(/\/[^/]*$/, '');
  if (dir && dir !== file) mkdirSync(dir, { recursive: true });
  if (existsSync(file) && readFileSync(file, 'utf8') === html) return;
  writeFileSync(file, html); written++;
}

const D = read('data.json') || { sports: [] };
const N = read('news.json') || { items: [] };
const F = read('features.json') || { items: [] };
const INDEX = readFileSync('index.html', 'utf8');

// ---------- the site's own policy and info pages, taken from index.html ----------
let PAGES = {};
{
  const a = INDEX.indexOf('const PAGES={'), b = INDEX.indexOf('};\nconst md', a);
  if (a > 0 && b > a) try { PAGES = new Function('return ' + INDEX.slice(a + 12, b + 1))(); } catch (e) { console.log('Could not read PAGES:', e.message); }
}

// ---------- sports ----------
const SPORTS = {
  'sri-lanka': { title: 'Sri Lanka cricket', h1: 'Sri Lanka cricket scores and results', group: 'Cricket',
    intro: ['Follow the Sri Lanka men’s and women’s teams across Tests, one-day internationals and T20 internationals, home and away. This page lists the latest Sri Lanka results with full scores and the next fixtures on the calendar.',
      'Cricket scores on ScoreClub come from a live cricket data feed and refresh every few minutes while a match is on. Open the live scoreboard for ball-by-ball totals and full scorecards.'] },
  cricket: { title: 'Cricket', h1: 'Cricket scores and results', group: 'Cricket',
    intro: ['International and franchise cricket from around the world: Tests, ODIs and T20Is between the major nations, plus leagues such as the Big Bash League, the IPL, the SA20 and the Pakistan Super League when they are in season.',
      'Each result shows both innings totals with overs and the winning margin. Scores refresh every few minutes during live play.'] },
  f1: { title: 'Formula 1', h1: 'Formula 1 results and standings', group: 'Motorsport',
    intro: ['Race results, the drivers’ championship and the constructors’ championship for the current Formula 1 season. After every grand prix we update the finishing order, the points tables and a short note on how the race was decided.',
      'Formula 1 races are held on Sundays, with qualifying on Saturday. Sprint weekends add a shorter race on Saturday.'] },
  'premier-league': { title: 'Premier League', h1: 'Premier League scores, fixtures and table', group: 'Football',
    intro: ['The Premier League is the top division of English football, with 20 clubs playing 38 matches each from August to May. The top four qualify for the Champions League and the bottom three are relegated to the Championship.',
      'This page shows the latest Premier League scores, the coming fixtures and the full league table, updated several times a day.'] },
  'champions-league': { title: 'Champions League', h1: 'Champions League scores, fixtures and table', group: 'Football',
    intro: ['The UEFA Champions League is Europe’s top club competition. Since 2024 it opens with a 36-team league phase in which every club plays eight matches. The top eight go straight to the round of 16, and the clubs placed ninth to 24th meet in a knockout play-off.',
      'Here you will find the latest Champions League results, upcoming fixtures and the league-phase table.'] },
  'la-liga': { title: 'La Liga', h1: 'La Liga scores, fixtures and table', group: 'Football',
    intro: ['La Liga is the top division of Spanish football, home to Real Madrid, Barcelona and Atlético Madrid among its 20 clubs. Each club plays 38 matches, and the top four qualify for the Champions League.',
      'Follow the latest La Liga results, the next round of fixtures and the full table on this page.'] },
  'serie-a': { title: 'Serie A', h1: 'Serie A scores, fixtures and table', group: 'Football',
    intro: ['Serie A is the top division of Italian football. Twenty clubs, including Inter, Milan, Juventus and Napoli, play 38 matches each, and the bottom three go down to Serie B.',
      'This page lists the latest Serie A scores, upcoming fixtures and the current table.'] },
  bundesliga: { title: 'Bundesliga', h1: 'Bundesliga scores, fixtures and table', group: 'Football',
    intro: ['The Bundesliga is the top division of German football. Eighteen clubs play 34 matches each, with a winter break in late December and early January. The 16th-placed club plays a relegation play-off against the third-placed team in the 2. Bundesliga.',
      'See the latest Bundesliga results, the next fixtures and the table here.'] },
  'ligue-1': { title: 'Ligue 1', h1: 'Ligue 1 scores, fixtures and table', group: 'Football',
    intro: ['Ligue 1 is the top division of French football. Since 2023 it has 18 clubs, each playing 34 matches, with Paris Saint-Germain the dominant side of recent seasons.',
      'Follow the latest Ligue 1 scores, coming fixtures and the full table on this page.'] },
  nba: { title: 'NBA', h1: 'NBA scores and standings', group: 'US sports',
    intro: ['The NBA has 30 teams split into the Eastern and Western Conferences. Each team plays 82 regular-season games from October to April. The top six in each conference reach the playoffs, and the teams placed seventh to tenth enter the play-in tournament.',
      'This page shows the latest NBA scores and the conference standings.'] },
  nfl: { title: 'NFL', h1: 'NFL scores, schedule and standings', group: 'US sports',
    intro: ['The NFL has 32 teams in two conferences, the AFC and NFC, each made up of four divisions. Teams play 17 regular-season games from September to January, and seven teams from each conference reach the playoffs, which end with the Super Bowl in February.',
      'Find the latest NFL scores, the coming week’s schedule and the division standings here.'] },
  nhl: { title: 'NHL', h1: 'NHL scores and standings', group: 'US sports',
    intro: ['The NHL has 32 teams across the Eastern and Western Conferences. Each team plays 82 regular-season games, and 16 teams qualify for the Stanley Cup playoffs in the spring.',
      'This page lists the latest NHL scores and the current standings.'] },
  ufc: { title: 'UFC', h1: 'UFC results and fight cards', group: 'Combat sports',
    intro: ['Results from UFC events around the world, from numbered pay-per-view cards to Fight Night shows. Each result names the winner and how the fight ended: knockout, submission or decision, with the round and time.',
      'Title fights and main events are listed first for each card.'] },
};
const SPORT_NAME = k => (SPORTS[k] && SPORTS[k].title) || k;

// ---------- page shell ----------
const CSS = `:root{color-scheme:dark;--bg:#0B1120;--card:#141d33;--ink:#f1f5ff;--mute:#9aa7c0;--line:#26324d;--acc:#CCFF00;--cyan:#00D2FF}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Inter,system-ui,sans-serif}
h1,h2,h3{font-family:"Barlow Condensed",Inter,sans-serif;font-weight:800;font-style:italic;line-height:1.08;margin:0;letter-spacing:.2px}
a{color:var(--cyan)}a:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:3px}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.top{border-bottom:1px solid rgba(255,255,255,.08)}
.top .wrap{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:68px;flex-wrap:wrap}
.top img{display:block;height:42px;width:auto}
.top nav{display:flex;gap:2px;flex-wrap:wrap}.top nav a{color:#c9d3e8;text-decoration:none;font-weight:600;font-size:14.5px;padding:10px 12px;border-radius:999px}
.top nav a:hover{background:rgba(255,255,255,.1);color:#fff}.top nav a.go{background:var(--acc);color:#0B1120}
@media(max-width:560px){.top img{height:34px}.top nav a:not(.go){display:none}}
.tabs{border-bottom:1px solid var(--line);overflow-x:auto}.tabs .wrap{display:flex;gap:4px;padding-block:8px}
.tabs a{flex:none;color:#fff;text-decoration:none;font-weight:600;font-size:14.5px;padding:8px 13px;border-radius:999px;white-space:nowrap}
.tabs a:hover{background:rgba(255,255,255,.1)}.tabs a[aria-current]{background:var(--acc);color:#0B1120}
.hero{position:relative;background:#0B1120 center/cover no-repeat;border-bottom:1px solid var(--line)}
.hero::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(11,17,32,.94),rgba(11,17,32,.72) 55%,rgba(11,17,32,.45))}
.hero .wrap{position:relative;padding-block:40px 34px}
.crumb{font-size:13.5px;color:#b8c4dd;margin:0 0 10px}.crumb a{color:#b8c4dd}
h1{font-size:clamp(32px,5vw,50px)}
.dek{color:#cdd6ea;font-size:18px;margin:12px 0 0;max-width:720px}
.meta{color:#9aa7c0;font-size:14px;margin-top:12px}
main{padding-block:26px 10px}
main h2{font-size:28px;margin:30px 0 12px}main h3{font-size:21px;margin:22px 0 8px}main h4{font:700 17px/1.3 Inter,sans-serif;margin:22px 0 6px}
.prose{max-width:720px}.prose p,.prose li{color:#dbe2f1}
.cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}@media(max-width:760px){.cols{grid-template-columns:minmax(0,1fr)}}
.list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.list li{display:flex;justify-content:space-between;gap:14px;padding:10px 2px;border-bottom:1px solid var(--line);font-size:15px}
.list li span{color:var(--mute);font-size:13.5px;text-align:right;flex:none;max-width:45%}
.list b{font-weight:600}.list .sc{font-variant-numeric:tabular-nums;color:var(--acc);font-weight:700;padding:0 4px}
.list small{display:block;color:var(--mute);font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14.5px;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line)}th{color:var(--mute);font-weight:600;font-size:13px}
td.n,th.n{text-align:right}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.card{display:flex;flex-direction:column;background:var(--card);border:1px solid rgba(255,255,255,.1);border-radius:12px;overflow:hidden;color:#fff;text-decoration:none}
.card:hover{border-color:var(--acc)}.card img{width:100%;height:120px;object-fit:cover;display:block}
.card div{padding:12px 14px 14px}.card b{display:block;line-height:1.35}.card p{margin:6px 0 0;color:#b8c4dd;font-size:14px;line-height:1.45}
.card small{display:block;margin-top:8px;color:#8e9bb8;font-size:12.5px}
.facts{background:var(--card);border-left:3px solid var(--acc);border-radius:8px;padding:12px 18px;margin:20px 0}
.facts ul{margin:6px 0 0;padding-left:20px}
.cta{display:inline-block;margin:22px 0 4px;background:var(--acc);color:#0B1120;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:999px}
.note{color:var(--mute);font-size:13.5px}
.faq details{border-bottom:1px solid var(--line);padding:10px 0}.faq summary{cursor:pointer;font-weight:600}
footer{margin-top:50px;border-top:1px solid var(--line);color:#8e9bb8;font-size:14px}
footer .cols4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px;padding-block:24px}
@media(max-width:760px){footer .cols4{grid-template-columns:repeat(2,minmax(0,1fr))}}
footer h2{font:700 16px/1.2 Inter,sans-serif;color:#fff;margin:0 0 8px}
footer nav a{display:block;color:#c9d3e8;text-decoration:none;padding:5px 0}footer nav a:hover{color:var(--acc)}
footer .base{border-top:1px solid var(--line);padding-block:16px 26px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}`;

const FONTS = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,800&family=Inter:wght@400;500;600;700&display=swap';
const TAB_ORDER = ['news', 'features', ...Object.keys(SPORTS)];
const tabs = cur => `<div class="tabs"><nav class="wrap" aria-label="Sections">${TAB_ORDER.filter(k => k === 'news' || k === 'features' ? true : D.sports.some(s => s.key === k)).map(k => {
  const name = k === 'news' ? 'News' : k === 'features' ? 'Features' : SPORT_NAME(k);
  return `<a href="/${k}/"${k === cur ? ' aria-current="page"' : ''}>${esc(name)}</a>`;
}).join('')}</nav></div>`;

const FOOTER = `<footer><div class="wrap cols4">
<nav aria-label="Football"><h2>Football</h2><a href="/premier-league/">Premier League</a><a href="/champions-league/">Champions League</a><a href="/la-liga/">La Liga</a><a href="/serie-a/">Serie A</a><a href="/bundesliga/">Bundesliga</a><a href="/ligue-1/">Ligue 1</a></nav>
<nav aria-label="Other sports"><h2>Other sports</h2><a href="/sri-lanka/">Sri Lanka cricket</a><a href="/cricket/">Cricket</a><a href="/f1/">Formula 1</a><a href="/nba/">NBA</a><a href="/nfl/">NFL</a><a href="/nhl/">NHL</a><a href="/ufc/">UFC</a></nav>
<nav aria-label="Read"><h2>Read</h2><a href="/news/">Sports news</a><a href="/features/">Features</a><a href="/#videos">Video highlights</a><a href="/">Live scores</a></nav>
<nav aria-label="ScoreClub"><h2>ScoreClub</h2><a href="/about/">About</a><a href="/contact/">Contact</a><a href="/faq/">FAQ</a><a href="/advertise/">Advertise</a><a href="/privacy/">Privacy policy</a><a href="/cookies/">Cookie policy</a><a href="/terms/">Terms of use</a></nav>
</div><div class="wrap base"><span>© ${new Date().getUTCFullYear()} ScoreClub · Independent sports scores and news</span><span>Photos from Unsplash</span></div></footer>`;

// Times in data.json are Sri Lanka time; this shows them in the reader's own time zone.
const TIME_JS = `<script>(function(){var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],R=/\\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),? (\\d{1,2}):(\\d{2}) ?(AM|PM)/;
document.querySelectorAll('[data-lk]').forEach(function(e){var m=e.textContent.match(R);if(!m)return;var n=new Date(),y=n.getFullYear(),mi=M.indexOf(m[3]),H=(+m[4]%12)+(m[6]==='PM'?12:0),t=Date.UTC(y,mi,+m[2],H,+m[5])-198e5;if(t-n>2e8*86.4)t=Date.UTC(y-1,mi,+m[2],H,+m[5])-198e5;else if(n-t>2e8*86.4)t=Date.UTC(y+1,mi,+m[2],H,+m[5])-198e5;var x=new Date(t);
e.textContent=e.textContent.replace(R,x.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})+', '+x.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}))});
var z=document.getElementById('tzn');if(z)z.textContent='Times are shown in your time zone.'})()</script>`;

function page({ path, title, desc, h1, dek = '', crumb = '', img = 'p-hero.jpg', body, cur = '', type = 'website', ld = null, meta = '', times = false }) {
  const url = SITE + path;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}" crossorigin="anonymous"></script>
<meta charset="utf-8">
<script>(function(t){if(!t)return;var s=document.createElement('script');s.defer=true;s.src='https://static.cloudflareinsights.com/beacon.min.js';s.setAttribute('data-cf-beacon',JSON.stringify({token:t,spa:true}));document.head.appendChild(s)})('${CF_TOKEN}')</script>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:site_name" content="ScoreClub"><meta property="og:type" content="${type}"><meta property="og:image" content="${SITE}/${img}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="theme-color" content="#0B1120">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n` : ''}<style>${CSS}</style>
</head>
<body>
<header class="top"><div class="wrap"><a href="/"><img src="/logo-full.png" alt="ScoreClub · Sports news and live scores" width="243" height="45"></a><nav aria-label="Site"><a href="/news/">News</a><a href="/features/">Features</a><a href="/about/">About</a><a class="go" href="/">Live scores</a></nav></div></header>
${tabs(cur)}
<div class="hero" style="background-image:url(/${esc(img)})"><div class="wrap">${crumb ? `<p class="crumb">${crumb}</p>` : ''}<h1>${esc(h1)}</h1>${dek ? `<p class="dek">${dek}</p>` : ''}${meta ? `<p class="meta">${meta}</p>` : ''}</div></div>
<main class="wrap">
${body}
</main>
${FOOTER}
${times ? TIME_JS : ''}
</body>
</html>
`;
}

const urls = [{ loc: '/', freq: 'hourly' }];
const crumbHome = '<a href="/">ScoreClub</a>';

// ---------- news archive: every story keeps its page ----------
const ARCH_FILE = 'news/index.json';
const arch = read(ARCH_FILE) || { items: [] };
const bySlug = new Map(arch.items.map(x => [x.slug, x]));
const storySlug = n => slug(n.title) || slug(n.summary) || 'story';
for (const n of N.items || []) {
  if (!n || !n.title) continue;
  let s = storySlug(n);
  const prev = bySlug.get(s);
  if (prev && prev.title !== strip(n.title)) { let i = 2; while (bySlug.has(`${s}-${i}`) && bySlug.get(`${s}-${i}`).title !== strip(n.title)) i++; s = `${s}-${i}`; }
  const old = bySlug.get(s);
  bySlug.set(s, { slug: s, title: strip(n.title), sport: n.sport, summary: strip(n.summary), body: strip(n.body), facts: (n.facts || []).map(strip), source: n.source || '', url: n.url || '', time: n.time || (old && old.time) || '', first: (old && old.first) || N.updated || new Date().toISOString() });
}
const story = [...bySlug.values()].sort((a, b) => String(b.first).localeCompare(String(a.first))).slice(0, 300);
const keep = new Set(story.map(x => x.slug));
writeJSON(ARCH_FILE, { items: story });
function writeJSON(f, o) { const s = JSON.stringify(o, null, 1) + '\n'; put(f, s); }

const SPORT_IMG = k => (D.sports.find(s => s.key === k) || {}).img || 'p-news.jpg';
const storyCard = n => `<a class="card" href="/news/${n.slug}/"><img src="/${esc(SPORT_IMG(n.sport))}" alt="" loading="lazy"><div><b>${esc(n.title)}</b><p>${esc(n.summary)}</p><small>${esc(SPORT_NAME(n.sport))}${n.time ? ' · ' + esc(n.time) : ''}${n.source ? ' · ' + esc(n.source) : ''}</small></div></a>`;
const nice = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Colombo' }); };

for (const n of story) {
  if (!keep.has(n.slug)) continue;
  const path = `/news/${n.slug}/`;
  const related = story.filter(x => x.sport === n.sport && x.slug !== n.slug).slice(0, 3);
  const body = `<article class="prose">
<p>${esc(n.body || n.summary)}</p>
${n.facts && n.facts.length ? `<div class="facts"><b>Key facts</b><ul>${n.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}
${n.source ? `<p class="note">This is a ScoreClub summary. Original reporting: ${n.url ? `<a href="${esc(n.url)}" rel="nofollow noopener" target="_blank">${esc(n.source)}</a>` : esc(n.source)}.</p>` : ''}
<a class="cta" href="/${esc(n.sport)}/">More ${esc(SPORT_NAME(n.sport))} scores and news</a>
</article>
${related.length ? `<h2>More ${esc(SPORT_NAME(n.sport))} stories</h2><div class="cards">${related.map(storyCard).join('')}</div>` : ''}`;
  put(`news/${n.slug}/index.html`, page({ path, title: `${n.title} · ScoreClub`, desc: n.summary, h1: n.title, dek: esc(n.summary),
    crumb: `${crumbHome} › <a href="/news/">News</a> › <a href="/${esc(n.sport)}/">${esc(SPORT_NAME(n.sport))}</a>`,
    meta: [nice(n.first), n.source ? 'Source: ' + esc(n.source) : ''].filter(Boolean).join(' · '),
    img: SPORT_IMG(n.sport), cur: 'news', type: 'article', body,
    ld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: n.title, description: n.summary, datePublished: n.first, image: [`${SITE}/${SPORT_IMG(n.sport)}`], mainEntityOfPage: SITE + path, publisher: { '@type': 'Organization', name: 'ScoreClub', logo: { '@type': 'ImageObject', url: SITE + '/logo-full.png' } } } }));
  urls.push({ loc: path, freq: 'weekly' });
}
put('news/index.html', page({ path: '/news/', title: 'Sports news · ScoreClub', desc: 'The latest sports news from cricket, football, Formula 1, the NBA, NFL, NHL and UFC, summarised by ScoreClub and updated every hour.',
  h1: 'Latest sports news', dek: 'Short, clear summaries of the day’s biggest stories in cricket, football, Formula 1, the NBA, NFL, NHL and UFC, updated every hour with a link to the original reporting.',
  crumb: crumbHome, img: 'p-news.jpg', cur: 'news',
  body: `<div class="cards">${story.slice(0, 60).map(storyCard).join('')}</div>${story.length > 60 ? `<h2>Older stories</h2><ul class="list">${story.slice(60).map(n => `<li><a href="/news/${n.slug}/">${esc(n.title)}</a><span>${esc(SPORT_NAME(n.sport))}</span></li>`).join('')}</ul>` : ''}` }));
urls.push({ loc: '/news/', freq: 'hourly' });

// ---------- features ----------
const feats = (F.items || []).filter(f => f && f.slug && Array.isArray(f.body));
const featCard = f => `<a class="card" href="/features/${esc(f.slug)}/"><img src="/${esc(f.img || 'p-hero.jpg')}" alt="" loading="lazy"><div><b>${esc(f.title)}</b><p>${esc(f.dek)}</p><small>${esc(SPORT_NAME(f.sport))} · ${esc(f.date)}${f.read ? ' · ' + esc(f.read) : ''}</small></div></a>`;
for (const f of feats) {
  const path = `/features/${f.slug}/`;
  const html = f.body.map(p => p.startsWith('## ') ? `<h2>${esc(p.slice(3))}</h2>` : `<p>${md(p)}</p>`).join('\n');
  const more = feats.filter(x => x.slug !== f.slug).slice(0, 3);
  put(`features/${f.slug}/index.html`, page({ path, title: `${f.title} · ScoreClub`, desc: f.dek, h1: f.title, dek: esc(f.dek),
    crumb: `${crumbHome} › <a href="/features/">Features</a> › <a href="/${esc(f.sport)}/">${esc(SPORT_NAME(f.sport))}</a>`,
    meta: [esc(f.date), esc(f.read), 'By ScoreClub'].filter(Boolean).join(' · '), img: f.img || 'p-hero.jpg', cur: 'features', type: 'article',
    body: `<article class="prose">${html}<a class="cta" href="/${esc(f.sport)}/">${esc(SPORT_NAME(f.sport))} scores and results</a></article>${more.length ? `<h2>More features</h2><div class="cards">${more.map(featCard).join('')}</div>` : ''}`,
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: f.title, description: f.dek, datePublished: f.iso, image: [`${SITE}/${f.img || 'p-hero.jpg'}`], author: { '@type': 'Organization', name: 'ScoreClub' }, mainEntityOfPage: SITE + path } }));
  urls.push({ loc: path, freq: 'monthly' });
}
if (feats.length) {
  put('features/index.html', page({ path: '/features/', title: 'Features: previews, reviews and analysis · ScoreClub', desc: 'Original ScoreClub previews, season reviews and analysis from cricket, football and Formula 1.',
    h1: 'Features', dek: 'Original previews, season reviews and analysis written by ScoreClub.', crumb: crumbHome, cur: 'features',
    body: `<div class="cards">${feats.map(featCard).join('')}</div>` }));
  urls.push({ loc: '/features/', freq: 'weekly' });
}

// ---------- sport pages ----------
const game = (s, g) => {
  if (s.kind === 'fight') return `<li><div><b>${esc(g.h)}</b> v <b>${esc(g.a)}</b>${g.note ? `<small>${esc(g.note)}</small>` : ''}</div><span>${esc(g.comp || '')}${g.comp && g.t ? '<br>' : ''}${esc(g.t || '')}</span></li>`;
  const sc = g.hs !== undefined && g.hs !== null && g.hs !== '' ? `<span class="sc">${esc(g.hs)} – ${esc(g.as)}</span>` : ' v ';
  return `<li><div><b>${esc(g.h)}</b>${sc}<b>${esc(g.a)}</b>${g.note || g.comp || g.tag ? `<small>${esc([g.comp, g.tag, g.note].filter(Boolean).join(' · '))}</small>` : ''}</div><span data-lk>${esc(g.t || '')}</span></li>`;
};
const fixture = g => `<li><div><b>${esc(g.h)}</b> v <b>${esc(g.a)}</b>${g.comp || g.tag ? `<small>${esc(g.comp || g.tag)}</small>` : ''}</div><span data-lk>${esc(g.t || '')}</span></li>`;
for (const s of D.sports || []) {
  const info = SPORTS[s.key]; if (!info) continue;
  const path = `/${s.key}/`;
  let body = `<div class="prose">${info.intro.map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
  const live = Array.isArray(s.live) ? s.live.filter(Boolean) : [];
  if (live.length) body += `<h2>Live now</h2><ul class="list">${live.slice(0, 10).map(g => game(s, g)).join('')}</ul>`;
  const cols = [];
  if (s.key === 'f1') {
    if (s.season) body += `<p class="note">${esc(s.season)}</p>`;
    if (s.race && s.race.rows) body += `<h2>${esc(s.race.name)}</h2><p class="note">${esc(s.race.t || '')}</p><table><thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th class="n">Time</th></tr></thead><tbody>${s.race.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="n">${esc(r[2])}</td></tr>`).join('')}</tbody></table>${s.race.note ? `<p>${esc(s.race.note)}</p>` : ''}`;
    if (s.drivers && s.drivers.length) cols.push(`<div><h2>Drivers’ championship</h2><table><thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th class="n">Pts</th></tr></thead><tbody>${s.drivers.slice(0, 22).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td class="n">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>`);
    if (s.teams && s.teams.length) cols.push(`<div><h2>Constructors’ championship</h2><table><thead><tr><th>Pos</th><th>Team</th><th class="n">Pts</th></tr></thead><tbody>${s.teams.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(Array.isArray(r) ? r[0] : r)}</td><td class="n">${esc(Array.isArray(r) ? r[r.length - 1] : '')}</td></tr>`).join('')}</tbody></table></div>`);
    if (s.next) body += `<h2>Next race</h2><p>${esc(typeof s.next === 'string' ? s.next : [s.next.name, s.next.t].filter(Boolean).join(' · '))}</p>`;
  } else {
    const R = (s.results || []).slice(0, 20), U = (s.upcoming || []).slice(0, 20);
    if (R.length) cols.push(`<div><h2>Latest results</h2><ul class="list">${R.map(g => game(s, g)).join('')}</ul></div>`);
    if (U.length) cols.push(`<div><h2>Fixtures</h2><ul class="list">${U.map(fixture).join('')}</ul><p class="note" id="tzn">Times are Sri Lanka time (UTC+5:30).</p></div>`);
  }
  if (cols.length) body += `<div class="cols">${cols.join('')}</div>`;
  if (s.table && s.table.rows && s.table.rows.length) {
    body += `<h2>${esc(s.name)} table</h2><table><thead><tr><th>#</th><th>Team</th><th class="n">W</th><th class="n">D</th><th class="n">L</th><th class="n">Pts</th></tr></thead><tbody>${s.table.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td><td class="n">${esc(r[1])}</td><td class="n">${esc(r[2])}</td><td class="n">${esc(r[3])}</td><td class="n">${esc(r[4])}</td></tr>`).join('')}</tbody></table>`;
    if (s.table.zones && s.table.zones.length) body += `<p class="note">${s.table.zones.map(z => `${esc(z[2])}: ${z[1] === 'top' ? 'top' : 'bottom'} ${esc(z[0])}`).join(' · ')}</p>`;
  }
  if (s.standings && s.standings.groups) {
    const c = s.standings.cols || ['W', 'L'];
    body += `<h2>${esc(s.name)} standings</h2><div class="cols">${s.standings.groups.map(g => `<div><h3>${esc(g.name)}</h3><table><thead><tr><th>#</th><th>Team</th>${c.map(x => `<th class="n">${esc(x)}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td>${c.map((_, j) => `<td class="n">${esc(r[j + 1])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</div>${s.standings.note ? `<p class="note">${esc(s.standings.note)}</p>` : ''}`;
  }
  const sn = story.filter(n => n.sport === s.key || (s.key === 'cricket' && n.sport === 'sri-lanka') || (s.key === 'sri-lanka' && n.sport === 'cricket')).slice(0, 6);
  if (sn.length) body += `<h2>${esc(info.title)} news</h2><div class="cards">${sn.map(storyCard).join('')}</div>`;
  const sf = feats.filter(f => f.sport === s.key);
  if (sf.length) body += `<h2>${esc(info.title)} features</h2><div class="cards">${sf.map(featCard).join('')}</div>`;
  body += `<a class="cta" href="/#${esc(s.key)}">Open the live ${esc(info.title)} scoreboard</a>`;
  put(`${s.key}/index.html`, page({ path, title: `${info.h1} · ScoreClub`, desc: info.intro[0].slice(0, 155).replace(/\s\S*$/, '') + '…', h1: info.h1,
    dek: `${esc(info.group)} on ScoreClub${D.updated ? ` · Updated ${esc(D.updated)}` : ''}`, crumb: `${crumbHome} › ${esc(info.group)}`, img: s.img || 'p-hero.jpg', cur: s.key, body, times: true }));
  urls.push({ loc: path, freq: 'hourly' });
}

// ---------- info pages ----------
const INFO = { about: 'About ScoreClub', contact: 'Contact ScoreClub', faq: 'Frequently asked questions', advertise: 'Advertise with ScoreClub', privacy: 'Privacy policy', cookies: 'Cookie policy', terms: 'Terms of use' };
const INFO_DESC = { about: 'ScoreClub is an independent sports site with live scores, results, tables and news for cricket, football, Formula 1, the NBA, NFL, NHL and UFC.', contact: 'How to reach the ScoreClub team for corrections, feedback and advertising.', faq: 'Answers to common questions about ScoreClub scores, news, the app and sign-up.', advertise: 'Ways to advertise with ScoreClub and reach sports fans around the world.', privacy: 'How ScoreClub collects, uses and protects your information, including cookies and advertising.', cookies: 'The cookies and similar technologies used on ScoreClub and how to control them.', terms: 'The terms that apply when you use ScoreClub.' };
const ABOUT_MORE = `<h4>What you will find here</h4><ul>
<li><a href="/sri-lanka/">Sri Lanka cricket</a> and <a href="/cricket/">international and franchise cricket</a>, with live scores during matches.</li>
<li>European football: the <a href="/premier-league/">Premier League</a>, <a href="/champions-league/">Champions League</a>, <a href="/la-liga/">La Liga</a>, <a href="/serie-a/">Serie A</a>, <a href="/bundesliga/">Bundesliga</a> and <a href="/ligue-1/">Ligue 1</a>, with fixtures and tables.</li>
<li><a href="/f1/">Formula 1</a> race results and championship standings.</li>
<li>US sports: the <a href="/nba/">NBA</a>, <a href="/nfl/">NFL</a> and <a href="/nhl/">NHL</a>, plus <a href="/ufc/">UFC</a> fight results.</li>
<li><a href="/news/">Sports news</a> updated every hour and longer <a href="/features/">features</a> with previews and analysis.</li></ul>
<h4>Where the scores come from</h4><p>Football fixtures, results and tables come from football-data.org. Cricket scores come from CricketData.org and refresh every few minutes during live matches. If you spot a mistake, please tell us on the <a href="/contact/">Contact page</a> and we will correct it.</p>`;
for (const [k, h1] of Object.entries(INFO)) {
  const p = PAGES[k]; if (!p) continue;
  let html = p[1].replace(/href="#([a-z0-9-]+)"/g, (m, id) => `href="${INFO[id] ? `/${id}/` : SPORTS[id] ? `/${id}/` : `/#${id}`}"`).replace(/ style="[^"]*"/g, '');
  if (k === 'about') html += ABOUT_MORE;
  put(`${k}/index.html`, page({ path: `/${k}/`, title: `${h1} · ScoreClub`, desc: INFO_DESC[k], h1, crumb: crumbHome, img: 'p-hero.jpg',
    body: `<div class="prose${k === 'faq' ? ' faq' : ''}">${html}</div>` }));
  urls.push({ loc: `/${k}/`, freq: 'monthly' });
}

// ---------- sitemap ----------
const today = new Date().toISOString().slice(0, 10);
const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u.loc}</loc><changefreq>${u.freq}</changefreq></url>`).join('\n')}\n</urlset>\n`;
put('sitemap.xml', sm);

// ---------- plain links block in index.html ----------
{
  const a = '<!--links-->', b = '<!--/links-->';
  let html = readFileSync('index.html', 'utf8');
  const i = html.indexOf(a), j = html.indexOf(b);
  if (i >= 0 && j > i) {
    const top = story.slice(0, 8).map(n => `<a class="story" href="/news/${n.slug}/"><img src="${esc(SPORT_IMG(n.sport))}" alt="" loading="lazy"><div><b>${esc(n.title)}</b><small>${esc(SPORT_NAME(n.sport))}${n.source ? ' · ' + esc(n.source) : ''}</small></div></a>`).join('');
    const next = html.slice(0, i + a.length) + top + html.slice(j);
    if (next !== html) { writeFileSync('index.html', next); written++; }
  }
}
console.log(`Pages: ${urls.length} URLs, ${written} files changed (${today})`);
