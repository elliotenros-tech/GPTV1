# Free website launch

GitHub stores the code; **Render Free** runs this Node.js app, and **Neon Free Postgres** saves events and tryouts between deployments. GitHub Pages alone cannot run the score fetcher or editor. No paid disk or database is included in `render.yaml`. Choose the providers' Free plans and check their current terms and limits before proceeding.

## 1. Back up your Mac schedules

Download the latest app ZIP, unzip it and start it with `npm ci` and `npm run dev`. Open the local editor at `/manage`, unlock it, then click **Download schedule backup**. Your saved Mac events are outside the downloaded project and will still be available. Keep the downloaded JSON backup until the online schedule is verified.

## 2. Create the database

1. Sign in at https://neon.com/ and create a **Free** project.
2. Select a region near Toronto if available.
3. Open **Connect** and copy the Postgres connection string (beginning `postgresql://`). Use the database owner role; the app creates its table automatically.

Treat the connection string as a password. Paste it only into the private `DATABASE_URL` field on Render. Do not send it in chat, add it to GitHub, or put it in commands/screenshots you share.

## 3. Deploy from GitHub

1. Sign in at https://render.com/ with GitHub and grant access to `elliotenros-tech/GPTV1`.
2. Choose **New → Blueprint**, select that repository, and use branch `main`. Render reads the included `render.yaml`.
3. Confirm the web service plan is **Free**, with no paid disk or Render database.
4. In the requested `DATABASE_URL` field, enter the Neon connection string privately.
5. Deploy. The build runs `npm ci && npm test`, then starts with `npm start`.
6. When Render shows the service as live, open the HTTPS address it provides. That is the public website address; it is not `localhost`.

The blueprint generates a private `ATHLETICS_EDITOR_CODE`. Find its value in Render's service **Environment** settings. Use that value on the online `/manage` page. Keep it private. Configured editor codes are not printed in server logs.

If using **Web Service** instead of Blueprint, choose Node runtime and Free, Build Command `npm ci && npm test`, Start Command `npm start`, and Health Check Path `/api/health`. Set `NODE_VERSION=24`, `NODE_ENV=production`, the private `DATABASE_URL`, and a private `ATHLETICS_EDITOR_CODE` with at least 12 characters. Do not set `TDSB_MODE=snapshot`.

## 4. Transfer and verify before sharing

1. Open the online `/manage` page and unlock it using the hosted editor code.
2. Click **Restore schedule backup**, choose your Mac backup, and confirm. This replaces online events and tryouts, but does not change TDSB scores. Remove remaining sample entries before sharing.
3. Open the public pages and verify your events, tryouts, Classroom codes and notes.
4. Check **Scores & games**. Only **Retrieved from TDSB** with a current timestamp establishes live retrieval from the host. HTTP 403 means a saved snapshot; hosting does not guarantee TDSB will allow access. Existing warnings remain visible.
5. Check on your phone and in a private browser window. Editing must require the editor code.
6. Restart or redeploy the service once and confirm saved events remain in Neon.

Free Render services may sleep while idle, so the first visit can be slower. Neon has free-tier compute, storage and usage limits too. Keep regular backups; this setup does not provide a paid uptime guarantee.

Automatic code deployment is disabled in the blueprint. After future GitHub pushes, use Render's manual deployment action to release them. Online form edits save immediately to the hosted database and do not require redeploying. Changes in your local Mac app do not automatically sync online after the initial backup transfer.

No hosting account, live database or public deployment is created simply by committing these files. The final hosted database and TDSB connection must be verified after you connect your accounts.

## Phone reminders

To enable optional one-hour event reminders, follow [NOTIFICATIONS.md](NOTIFICATIONS.md). This needs additional private environment variables and a scheduled GitHub Actions check; deploying alone does not enable deliveries.

## School login

Before deploying the account gate, set ATHLETICS_SIGNUP_CODE in Render Environment to a school-only registration code of at least 12 characters. Keep DATABASE_URL configured for persistent Neon accounts. All visitors see Log in / Create account first; students enter the registration code only when creating an account. The editor code and cron secret stay separate. See [ACCOUNTS.md](ACCOUNTS.md).
