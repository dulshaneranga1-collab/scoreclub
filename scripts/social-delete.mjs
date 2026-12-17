// Deletes ScoreClub posts whose caption starts with one of the given phrases (MATCH, separated by "|").
// Only touches the ScoreClub Page and @scoreclublive. DRY=1 lists without deleting.
const T = process.env.META_PAGE_TOKEN, G = 'https://graph.facebook.com/v27.0', DRY = process.env.DRY === '1';
const MATCH = String(process.env.MATCH || '').split('|').map(s => s.trim()).filter(Boolean);
if (!T || !MATCH.length) { console.log('RESULT: missing token or MATCH'); process.exit(0); }
console.log('RESULT: matching', JSON.stringify(MATCH));
const j = async (p, o) => (await fetch(`${G}${p}${p.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(T)}`, o)).json();
const me = await j('/me?fields=id,name,instagram_business_account{id,username}');
if (me.id !== '1531953316668313') { console.log('RESULT: refusing, token is not the ScoreClub Page'); process.exit(0); }
const hit = t => MATCH.some(m => String(t || '').includes(m));
const fb = await j(`/${me.id}/posts?fields=id,message,created_time&limit=50`);
for (const p of fb.data || []) console.log('RESULT: fb post', p.created_time, JSON.stringify(String(p.message || '').split('\n')[0].slice(0, 70)));
for (const p of fb.data || []) if (hit(p.message)) {
  console.log('RESULT: Facebook match', p.id, p.created_time, JSON.stringify(String(p.message).split('\n')[0]));
  if (!DRY) console.log('RESULT: Facebook delete', JSON.stringify(await j(`/${p.id}`, { method: 'DELETE' })));
}
const ig = me.instagram_business_account;
if (ig?.username === 'scoreclublive') {
  const m = await j(`/${ig.id}/media?fields=id,caption,timestamp,permalink&limit=50`);
  for (const p of m.data || []) console.log('RESULT: ig post', p.timestamp, JSON.stringify(String(p.caption || '').split('\n')[0].slice(0, 70)));
  for (const p of m.data || []) if (hit(p.caption)) {
    console.log('RESULT: Instagram match', p.id, p.timestamp, p.permalink, JSON.stringify(String(p.caption).split('\n')[0]));
    if (!DRY) console.log('RESULT: Instagram delete', JSON.stringify(await j(`/${p.id}`, { method: 'DELETE' })));
  }
}
