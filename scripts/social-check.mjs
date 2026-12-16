// Checks the META_PAGE_TOKEN secret without posting anything.
const T = process.env.META_PAGE_TOKEN, G = 'https://graph.facebook.com/v27.0';
if (!T) { console.log('RESULT: META_PAGE_TOKEN secret is missing'); process.exit(0); }
const get = async p => (await fetch(`${G}${p}${p.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(T)}`)).json();
const me = await get('/me?fields=id,name,instagram_business_account{id,username}');
if (me.error) { console.log('RESULT: token error -', me.error.message); process.exit(0); }
console.log('RESULT: Page =', me.name, '| id', me.id);
console.log('RESULT: Instagram =', me.instagram_business_account ? '@' + me.instagram_business_account.username : 'NOT LINKED');
const perm = await get('/me/permissions');
if (perm.data) console.log('RESULT: user-type token, permissions:', perm.data.filter(x => x.status === 'granted').map(x => x.permission).join(', '));
else console.log('RESULT: Page token OK');
