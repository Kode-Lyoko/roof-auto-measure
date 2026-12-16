#!/usr/bin/env bash
# ContRACtor daily review — runs every check against one copy of the tool and prints one summary block.
#   bash run_daily.sh /path/to/live.html [/path/to/previous.html]
# Needs node + playwright (preinstalled in Claude Code cloud sessions). Fetches SheetJS and axe-core from npm on first run.
set -u
KIT="$(cd "$(dirname "$0")" && pwd)"; LIVE="$1"; PREV="${2:-$1}"
mkdir -p "$KIT/lib" "$KIT/shots"
if [ ! -f "$KIT/lib/package/dist/xlsx.full.min.js" ]; then (cd "$KIT/lib" && npm pack xlsx@0.18.5 --silent >/dev/null && tar xzf xlsx-0.18.5.tgz); fi
if [ ! -f "$KIT/lib/axe/axe.min.js" ]; then (cd "$KIT/lib" && mkdir -p axetmp && cd axetmp && npm pack axe-core@4.10.2 --silent >/dev/null && tar xzf axe-core-4.10.2.tgz && mv package ../axe && cd .. && rm -r axetmp); fi
cd "$KIT"
run(){ echo; echo "=== $1"; shift; timeout 900 "$@" 2>&1 | tail -40; }
run "Version"            grep -o "APP_VERSION='[^']*'" "$LIVE"
run "Ranking stress"     node ranking_stress_test.js "$LIVE"
run "Accessibility"      node a11y_audit.js "$LIVE"
run "Contrast detail"    node a11y_contrast.js "$LIVE"
run "Speed (taps)"       node perf2.js "$LIVE"
run "Speed (startup)"    node t4.js "$LIVE"
run "Phones"             node phone_gap.js "$LIVE"
run "Exports vs previous" node t11.js "$PREV" "$LIVE"
run "Accounts left out"  node t15.js "$PREV" "$LIVE"
run "Features"           bash -c "node t2.js '$LIVE'; node t5.js '$LIVE'; node t6.js '$LIVE'; node t9.js '$LIVE'; node t10.js '$LIVE'; node t13.js '$LIVE'"
run "Contact list loop"  node t12.js "$LIVE"
echo; echo "Screenshots in $KIT/shots"
