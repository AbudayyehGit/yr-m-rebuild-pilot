# YouRadius.com — Upload & Forget Setup
1. Extract this zip directly at the repository root (no double-nested folder).
2. Push to main on GitHub.
3. GitHub Actions runs verify.yml and ui-guard.yml automatically; Vercel deploys yr-m-rebuild-pilot.vercel.app.

## Persistence Boundary
- yr_audit_queue in portal.html and admin.html is stored locally in browser localStorage per device/browser until a backend intake endpoint is connected.
