# Neon service setup and verification

Target supplied by the user:

- Organization: `org-little-dust-88230913`
- Project: `crimson-mode-01035329`
- Existing branch: `production`
- Services: Postgres, AI Gateway, Realtime

## Current status

Neon CLI 9.10.0 is installed in the cloud workspace at `/workspace/.tools/neon/bin/neon`. The local `.neon` project link and `neon.ts` were generated. Neon skills are installed under `.agents/skills`. The global Codex plugin installation failed due to user-directory permissions; project-local skills were installed successfully instead. Dependencies installed successfully after using a writable npm cache.

The CLI explicitly reported **linked, not verified**. `neon deploy` and `neon login` both failed to reach Neon. Read-only HTTPS checks to `console.neon.tech` and `oauth2.neon.tech` returned proxy CONNECT 403, before reaching the remote API. No browser login URL was obtained. No `.env` or `.env.local` was pulled, and no remote provisioning, project region, or account model access was verified. A network draft adds `console.neon.tech`, `oauth2.neon.tech`, and `neon.com` while preserving the existing TDSB destination; that draft must be applied in environment settings before it affects this instance. Branch-specific database, gateway and Realtime hosts must also be allowed once known.

## Resume on a machine with Neon access

From the app directory:

```sh
npm i -g neon@latest
neon login
```

Finish sign-in in the browser. If the global install fails, use `npx neon@latest` instead of `neon` below. A login on your Mac authenticates your Mac, not this cloud machine; credentials are not transferred through chat.

```sh
neon init -y --org-id org-little-dust-88230913 --project-id crimson-mode-01035329 --branch production --services postgres,ai-gateway,realtime
neon deploy
```

If agent-plugin installation fails but the project-local skills already exist, retry init with the supported `--no-agent-setup` flag. Keep the same organization, project and branch. Do not create an unrelated project as a workaround.

The CLI writes service env vars to `.env.local` unless `.env` already exists. Both are ignored by Git. Server startup loads these files automatically without overriding process-injected values. Keep credentials private. AI Gateway and Realtime availability depends on the project's region; verify it in Neon before attempting live tests. AI inference also requires an enabled model and may require credits. This setup does not purchase credits or upgrade any plan.

## Wiring

- **Postgres:** existing `@neondatabase/serverless` HTTPS driver and schedule store use `DATABASE_URL`. The app keeps its existing driver and schema rather than replacing its architecture.
- **AI Gateway:** editor-only `POST /api/editor/tryout-draft` uses `NEON_AI_GATEWAY_BASE_URL` and `NEON_AI_GATEWAY_TOKEN`. It discovers enabled models dynamically. The optional tryout editor action drafts a notice for review; it does not publish automatically. Calls require the editor code and use AI credits only when requested.
- **Realtime:** `GET /api/schedules/live` seals a fixed read-only query of the intentionally public schedules. `NEON_REALTIME_SECRET` and the database connection remain server-only. The browser receives only `NEON_REALTIME_URL` and an expiring encrypted capability, subscribes with `@neon/realtime/client`, and renews it. Existing polling remains a fallback when Realtime is unavailable.

This updates school events/tryouts in realtime. It does not turn TDSB's external website into a live feed or resolve its HTTP 403.

## Build, start and check

```sh
npm ci
npm run build
npm test
npm start
```

Set a private `ATHLETICS_EDITOR_CODE` (at least 12 characters) in your local env file before starting if you want to run the service check against the running app. Do not share it. In a second terminal in the same app directory:

```sh
npm run check:neon
```

The check uses the env files and defaults to the app at `http://localhost:3000` (`NEON_CHECK_ORIGIN` overrides it). It exits nonzero when any requested service is missing or fails; missing services are reported as **BLOCKED**, never passed or silently skipped.

- Postgres: reads the real database-backed schedule and the app health endpoint.
- AI: requests a real, small editor draft through the app. This consumes gateway credits if an enabled model is available.
- Realtime: subscribes to the actual schedule query, waits for a live snapshot, creates one clearly named temporary verification event through the protected editor API, waits for it to arrive through Realtime, and removes it. If cleanup fails, the script explicitly tells you to remove that test event in the editor. It never overwrites an existing event.

The build checks application JavaScript and generates `public/realtime.js`; no secrets are embedded in the bundle. The generated bundle is ignored by Git and must be produced during deployment. Render's build command includes dev dependencies for esbuild.

Local build and unit tests do not establish working remote services. Until authenticated deployment and the live checks pass, Postgres, AI inference and Realtime on this project remain unverified. Neon service deployment also does not deploy the Node.js website; follow `DEPLOYMENT.md` for the web host and add the pulled service variables privately to its environment.
