#!/usr/bin/env bash
# Makes a fresh git worktree ready for tests, typechecks and builds, without an install.
#   bash scripts/worktree-ready.sh
# Links the dependencies of another checkout of this repository on this machine that has the same
# package-lock.json. Run it inside the worktree. Running it again changes nothing.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
cd "$here"
folders=(. client server analytics-service payout-service payment-intent-service)

donor=""
while read -r _ path; do
  [ "$path" = "$here" ] && continue
  [ -d "$path/node_modules" ] && [ ! -L "$path/node_modules" ] || continue
  [ -d "$path/packages/i18n/dist" ] || continue
  cmp -s package-lock.json "$path/package-lock.json" || continue
  donor=$path
  break
done < <(git worktree list --porcelain | grep '^worktree ')

if [ -d node_modules ] && [ ! -L node_modules ]; then
  echo "This checkout has its own node_modules. Nothing to do."
  exit 0
fi
if [ -z "$donor" ]; then
  echo "No checkout with the same package-lock.json has dependencies installed. Run: npm ci" >&2
  exit 1
fi
for f in "${folders[@]}"; do
  [ -d "$donor/$f/node_modules" ] && [ -d "$f" ] && ln -sfn "$donor/$f/node_modules" "$f/node_modules"
done
[ -e packages/i18n/dist ] || ln -s "$donor/packages/i18n/dist" packages/i18n/dist
echo "Ready. Dependencies are linked from $donor"
echo "Do not run npm install here: it would change that checkout. If you edit packages/i18n, or the lock file, run npm ci in this worktree after removing the links."
echo "One test file:  npx tsx --test server/test/<name>.test.ts   or, in client/:  npx vitest run src/<name>.test.ts"
