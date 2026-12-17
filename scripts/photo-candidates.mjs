// Collects free-licence photo candidates from Wikimedia Commons into numbered contact sheets for a person to review.
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const GROUPS = JSON.parse(process.env.GROUPS || '{}');
const UA = { 'User-Agent': 'ScoreClubBot/1.0 (https://scoreclub.xyz; scoreclubhelp@gmail.com)' };
const OKLIC = /^(cc0|public domain|cc by(-sa)? [\d.]+)/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = h => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
async function search(q, n = 12) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '40', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1600' });
  let j = {};
  for (let t = 0; t < 4; t++) { const r = await fetch(u, { headers: UA }); if (r.ok) { j = await r.json(); if (j.query || !j.error) break; } await sleep(3000 * (t + 1)); }
  await sleep(1200);
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => ({ t: p.title, i: p.imageinfo?.[0] }))
    .filter(({ t, i }) => i && i.width >= 1200 && i.width > i.height * 1.2 && /\.jpe?g$/i.test(t) && OKLIC.test(i.extmetadata?.LicenseShortName?.value || ''))
    .slice(0, n).map(({ t, i }) => ({ title: t, url: i.thumburl || i.url, credit: `${strip(i.extmetadata.Artist?.value).slice(0, 60) || 'Wikimedia Commons'} · ${i.extmetadata.LicenseShortName.value}` }));
}
const thumb = async url => {
  for (let t = 0; t < 4; t++) {
    try { const r = await fetch(url, { headers: UA }); const ty = r.headers.get('content-type') || '';
      if (r.ok && ty.startsWith('image/')) { await sleep(400); return `data:${ty};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`; } } catch {}
    await sleep(3000 * (t + 1));
  }
  return '';
};
mkdirSync('out', { recursive: true });
const all = {};
let pw; try { pw = await import('playwright-core'); } catch { execSync('npm i --no-save --silent playwright-core@1', { stdio: 'inherit' }); pw = await import('playwright-core'); }
const browser = await pw.chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync) });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
for (const [g, queries] of Object.entries(GROUPS)) {
  const items = []; const seen = new Set();
  for (const q of queries) for (const c of await search(q, 8)) if (!seen.has(c.title)) { seen.add(c.title); items.push({ ...c, q }); }
  all[g] = items;
  const cells = []; for (const [n, c] of items.entries()) cells.push(await (async (c, n) => `<div class=c><img src="${await thumb(c.url)}"><b>${g}-${n}</b><small>${c.title.replace('File:', '').slice(0, 60)}</small></div>`)(c, n));
  await page.setContent(`<style>body{margin:0;font:13px sans-serif;background:#111;color:#fff}.g{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding:6px}.c img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}.c b{font-size:20px;color:#cf0}.c small{display:block;color:#aaa;height:30px;overflow:hidden}h1{margin:6px}</style><h1>${g}</h1><div class=g>${cells.join('')}</div>`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `out/${g}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
  console.log(g, items.length);
}
writeFileSync('out/candidates.json', JSON.stringify(all, null, 1));
await browser.close();
