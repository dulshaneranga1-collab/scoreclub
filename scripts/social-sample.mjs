// Writes sample live scores for the preview workflow only.
import { writeFileSync, readFileSync } from 'node:fs';
const l = JSON.parse(readFileSync('live.json', 'utf8'));
l.cricket = [
  { st: 'live', comp: '2nd ODI · India v Sri Lanka', h: 'India', a: 'Sri Lanka', hs: '', as: '287/8 (50)', note: 'Sri Lanka opt to bat', t: 'LIVE' },
  { st: 'done', comp: '2nd ODI · Sri Lanka tour of India', h: 'India', a: 'Sri Lanka', hs: '397/8 (50)', as: '301/10 (39.4)', note: 'India won by 96 runs', t: 'Result', venue: 'M. Chinnaswamy Stadium' },
  { st: 'done', comp: '3rd T20I · Australia v England', h: 'Australia', a: 'England', hs: '181/5 (20)', as: '169/9 (20)', note: 'Australia won by 12 runs', t: 'Result' }];
l.football = [
  { key: 'premier-league', st: 'live', h: 'Arsenal', a: 'Chelsea', hs: 1, as: 0, t: 'Half-time', utc: '2026-12-16T12:30:00Z' },
  { key: 'champions-league', st: 'done', h: 'Real Madrid', a: 'Man City', hs: 2, as: 2, t: 'Full time', utc: '2026-12-15T20:00:00Z' }];
writeFileSync('live.json', JSON.stringify(l));
