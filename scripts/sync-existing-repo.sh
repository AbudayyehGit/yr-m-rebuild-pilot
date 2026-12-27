#!/usr/bin/env bash
set -euo pipefail

# Sync this workspace into the existing GitHub repo without creating a new one.
# Authenticate locally first via `gh auth login`, SSH agent, or git credential helper.
# Never hardcode tokens or secrets in this file.

REMOTE_URL="${1:-https://github.com/AbudayyehGit/yr-m-rebuild-pilot.git}"
BRANCH="main"

if [ ! -d ".git" ]; then
  git init -b "$BRANCH"
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REMOTE_URL"
else
  git remote add origin "$REMOTE_URL"
fi

echo "Remote origin -> $(git remote get-url origin)"
git fetch origin "$BRANCH"
git status -s

echo ""
echo "Next steps to merge safely without overwriting remote history:"
echo "  1. git checkout -B $BRANCH"
echo "  2. git add -A && git commit -m \"feat: sync verified YouRadius.com pilot baseline\""
echo "  3. git pull --rebase --allow-unrelated-histories origin $BRANCH"
echo "     (Resolve any conflicts keeping your preferred files, then continue rebase)"
echo "  4. npm run verify && npm run build"
echo "  5. git push -u origin $BRANCH"
