// Checks the META_PAGE_TOKEN secret. Upload tests use published=false (hidden) and are deleted at once.
import { readFileSync } from 'node:fs';
const T = process.env.META_PAGE_TOKEN, G = 'https://graph.facebook.com/v27.0';
if (!T) { console.log('RESULT: META_PAGE_TOKEN secret is missing'); process.exit(0); }
const show = (n, j) => console.log('RESULT:', n, JSON.stringify(j.error ? { msg: j.error.message, type: j.error.type, code: j.error.code, sub: j.error.error_subcode, user: j.error.error_user_msg } : j));
const me = await (await fetch(`${G}/me?fields=id,name,tasks,instagram_business_account{id,username}&access_token=${T}`)).json(); show('me', me);
if (me.error) process.exit(0);
const del = async id => id && show('delete', await (await fetch(`${G}/${id}?access_token=${T}`, { method: 'DELETE' })).json());
// A: by URL
let a = await (await fetch(`${G}/${me.id}/photos`, { method: 'POST', body: new URLSearchParams({ url: 'https://scoreclub.xyz/p-hero.jpg', published: 'false', access_token: T }) })).json(); show('url upload', a); await del(a.id);
// B: multipart file
const fd = new FormData(); fd.append('source', new Blob([readFileSync('p-hero.jpg')], { type: 'image/jpeg' }), 'p.jpg'); fd.append('published', 'false'); fd.append('access_token', T);
let b = await (await fetch(`${G}/${me.id}/photos`, { method: 'POST', body: fd })).json(); show('file upload', b); await del(b.id);
