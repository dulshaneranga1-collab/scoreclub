#!/usr/bin/env bash
# Runs the live update about every 5 minutes for ~55 minutes, so scores and social posts
# stay timely even though GitHub only starts scheduled runs every 30-60 minutes.
git config user.name "ScoreClub bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
ROUNDS=${ROUNDS:-11}
# Folders written by scripts/pages.mjs (one plain HTML page per sport, story, feature and info page)
PAGE_DIRS="news features about contact faq advertise privacy cookies terms sri-lanka cricket f1 premier-league champions-league la-liga serie-a bundesliga ligue-1 nba nfl nhl ufc"
for i in $(seq 1 "$ROUNDS"); do
  echo "::group::Round $i ($(date -u +%H:%M) UTC)"
  git pull -q --rebase --autostash || { git rebase --abort 2>/dev/null; git reset -q --hard origin/main; }
  node scripts/live.mjs || echo "Live scores skipped"
  if [ "$i" = 1 ] || [ "$i" = 7 ]; then node scripts/videos.mjs || echo "Videos skipped"; fi
  if [ "$i" = 1 ] || [ "$i" = 7 ]; then node scripts/scores.mjs || echo "Scores skipped"; fi
  node scripts/social.mjs || echo "Social posts skipped"
  if [ "$i" = 1 ]; then node scripts/insights.mjs || echo "Insights skipped"; fi
  node scripts/prerender.mjs || echo "Prerender skipped"
  node scripts/pages.mjs || echo "Pages skipped"
  if [ -n "$(git status --porcelain live.json videos.json index.html data.json social cricket-cache.json sitemap.xml $PAGE_DIRS 2>/dev/null)" ]; then
    git add -A live.json videos.json index.html data.json social sitemap.xml $PAGE_DIRS $(ls cricket-cache.json 2>/dev/null)
    git commit -qm "Live scores, results and tables"
    for t in 1 2 3; do git pull -q --rebase --autostash && git push -q && break; sleep 5; done
    gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds" >/dev/null 2>&1 || echo "Pages build request skipped"
  else echo "Nothing new"; fi
  echo "::endgroup::"
  if [ "$i" -lt "$ROUNDS" ]; then sleep 290; fi
done
exit 0
