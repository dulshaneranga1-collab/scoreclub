# Juno – post review log
- 2026-12-18 07:40 Colombo · ft:cricket:India|Sri Lanka:2026-12-18 · Approved · Scores, overs and 96-run margin match data.json; India and Sri Lanka flags correct, team-colour split clean, caption fine
- 2026-12-18 07:40 Colombo · ft:cricket:Adelaide Strikers|Sydney Thunder:2026-12-18 · Approved · Scores, overs and 18-run margin match data.json; Thunder and Strikers crests now correct, team-colour split clean, caption fine
- 2026-12-18 07:40 Colombo · ft:cricket:Canada|Jersey:2026-12-18 · Rejected · Facts match data, but Jersey badge is still a low-quality pixelated image with black corners
- 2026-12-18 07:40 Colombo · ft:cricket:Brisbane Heat|Hobart Hurricanes:2026-12-18 · Rejected · Duplicate: this result was already approved and posted under the 2026-12-17 key
- 2026-12-18 07:40 Colombo · ft:cricket:Italy|Kuwait:2026-12-18 · Rejected · Duplicate: this result was already approved and posted under the 2026-12-17 key
- 2026-12-17 19:35 Colombo · ft:cricket:Brisbane Heat|Hobart Hurricanes:2026-12-17 · Approved · Scores, overs and 5-wkt margin match live.json/data.json; both crests correct, team-colour split clean, caption fine
- 2026-12-17 19:35 Colombo · ft:cricket:Italy|Kuwait:2026-12-17 · Approved · Scores, overs and 52-run margin match live.json/data.json; Italy and Kuwait flags correct, layout clean, caption fine
- 2026-12-17 19:35 Colombo · ft:cricket:Canada|Jersey:2026-12-17 · Rejected · Facts match data, but Jersey badge is a low-quality pixelated image with black corners and the large background version looks broken
- 2026-12-17 19:35 Colombo · news:sauce-gardner-out-with-neck-fracture · Rejected · Background photo is a cricket stadium, wrong sport for an NFL Colts injury story

- 2026-12-17 · news:nuggets-trade-gordon-to-clippers · Rejected · trade terms and 14-10 record confirmed (NBA.com, Hoops Rumors), but photo shows Suns v Raptors with PHX branding (wrong teams) and caption has #NBA twice.
- Fix needed: (Theo) social.mjs adds the sport tag (#NBA) and then the story tags again, so #NBA repeats; de-duplicate hashtags.
- 2026-12-17 · news:liverpool-kids-power-into-semis · Approved · Liverpool 4–2 Bournemouth, Munoz 2, McConnell, Nyoni and 0/7 cup QF stat confirmed (Sky Sports, Tempo); clean layout, Anfield photo.
- 2026-12-17 · ft:cricket:Adelaide Strikers|Sydney Thunder:2026-12-17 · Rejected · team logos fall back to plain initials circles (ST/AS), stray dash next to the divider, not the approved team-colour split design.
- Design fix needed: (Theo) cricket result posts render initials circles when no BBL crest is found and leave a stray "–" by the centre divider; use the approved team-colour split with crests/flags, and hide the separator.
