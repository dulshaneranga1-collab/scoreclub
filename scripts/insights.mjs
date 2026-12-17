// Daily social stats for the analytics specialist: followers and per-post engagement on the ScoreClub Page and @scoreclublive.
// Read-only. Writes social/insights.json (keeps 60 days of daily snapshots).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const T = process.env.META_PAGE_TOKEN, G = 'https://graph.facebook.com/v27.0', FILE = 'social/insights.json';
const prev = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { days: [] };
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
if (!T || prev.days.some(d => d.date === today)) process.exit(0);
const j = async p => (await fetch(`${G}${p}${p.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(T)}`)).json();
const me = await j('/me?fields=id,name,followers_count,fan_count,instagram_business_account{id,username,followers_count,media_count}');
if (me.id !== '1531953316668313') { console.log('Insights: not the ScoreClub Page'); process.exit(0); }
const fb = await j(`/${me.id}/posts?fields=id,created_time,message,permalink_url,shares,reactions.summary(total_count),comments.summary(total_count)&limit=40`);
const ig = me.instagram_business_account ? await j(`/${me.instagram_business_account.id}/media?fields=id,timestamp,caption,permalink,like_count,comments_count,media_type&limit=40`) : { data: [] };
const day = {
  date: today,
  facebook: { followers: me.followers_count ?? null, likes: me.fan_count ?? null,
    posts: (fb.data || []).map(p => ({ at: p.created_time, title: String(p.message || '').split('\n')[0].slice(0, 80), url: p.permalink_url, reactions: p.reactions?.summary?.total_count ?? 0, comments: p.comments?.summary?.total_count ?? 0, shares: p.shares?.count ?? 0 })) },
  instagram: { followers: me.instagram_business_account?.followers_count ?? null, posts_total: me.instagram_business_account?.media_count ?? null,
    posts: (ig.data || []).map(p => ({ at: p.timestamp, title: String(p.caption || '').split('\n')[0].slice(0, 80), url: p.permalink, likes: p.like_count ?? 0, comments: p.comments_count ?? 0, type: p.media_type })) }
};
prev.days = [day, ...prev.days].slice(0, 60);
writeFileSync(FILE, JSON.stringify(prev, null, 1));
console.log('Insights saved for', today, '- FB followers', day.facebook.followers, '- IG followers', day.instagram.followers);
