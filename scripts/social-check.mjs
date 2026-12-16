// Checks the META_PAGE_TOKEN secret. Upload tests use published=false (hidden) and are deleted at once.
import { readFileSync } from 'node:fs';
const T = process.env.META_PAGE_TOKEN, G = 'https://graph.facebook.com/v27.0';
if (!T) { console.log('RESULT: META_PAGE_TOKEN secret is missing'); process.exit(0); }
const show = (n, j) => console.log('RESULT:', n, JSON.stringify(j.error ? { msg: j.error.message, type: j.error.type, code: j.error.code, sub: j.error.error_subcode, user: j.error.error_user_msg } : j));
const me = await (await fetch(`${G}/me?fields=id,name,instagram_business_account{id,username}&access_token=${T}`)).json(); show('me', me);
if (me.error) process.exit(0);
const del = async id => id && show('delete', await (await fetch(`${G}/${id}?access_token=${T}`, { method: 'DELETE' })).json());
// Latest posts (read only)
const fp = await (await fetch(`${G}/${me.id}/posts?fields=created_time,permalink_url&limit=2&access_token=${T}`)).json(); show('facebook posts', fp);
if (me.instagram_business_account) { const im = await (await fetch(`${G}/${me.instagram_business_account.id}/media?fields=timestamp,permalink&limit=2&access_token=${T}`)).json(); show('instagram posts', im); }
