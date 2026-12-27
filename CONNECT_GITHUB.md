# Connect to Existing GitHub Repo

Target repository (do **not** create a new repo):
`https://github.com/AbudayyehGit/yr-m-rebuild-pilot.git` (`main` -> `yr-m-rebuild-pilot.vercel.app`)

## Already Prepared Here
- Local Git initialized on branch `main` with `origin` set to `https://github.com/AbudayyehGit/yr-m-rebuild-pilot.git`
- `.github/workflows/verify.yml` (runs `npm ci`, `npm run build`, `npm run verify`)
- `.github/workflows/ui-guard.yml` (runs `node scripts/verify-ui.mjs`)
- `scripts/sync-existing-repo.sh` (zero-secret helper for fetching/syncing with your local GitHub auth)

## Push From Your Local Machine
1. Download/export this workspace into a local folder (or run `git` inside your local clone of `yr-m-rebuild-pilot`).
2. Authenticate locally with GitHub (`gh auth login` or SSH key). Never store personal access tokens inside repo files.
3. Run:
   ```bash
   bash scripts/sync-existing-repo.sh
   ```
   Or manually inside your existing clone after copying the files over:
   ```bash
   git status
   npm run verify && npm run build
   git add -A
   git commit -m "feat: sync verified YouRadius.com pilot baseline"
   git push origin main
   ```

Note: This workspace container cannot authenticate to GitHub on your behalf, so the final `fetch`/`push` must be run with your own GitHub credentials.
