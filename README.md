# Parkdale Athletics

A responsive athletics hub for Parkdale Collegiate Institute, with intramural schedules, tryouts, and recent scores. Includes a collapsible sidebar and sport filters.

## Install on a phone

After deploying the latest code to the HTTPS website, open it in the phone's browser. On iPhone, use Safari → Share → Add to Home Screen (enable Open as Web App if offered). On Android, use Chrome → Install app or Add to Home screen. The footer's **Install app** button either opens Chrome's installation prompt or shows these instructions. The installed app uses the same hosted schedules and editor.

The manifest supplies standalone display mode, school colors and local panther icons (including Apple and maskable sizes). A service worker serves a dedicated offline screen if navigation fails. It does not cache live schedules, scores, editor pages, API responses, credentials or Realtime capabilities. Internet access remains necessary for current data and edits. A new worker shows **Update app** instead of forcing a reload while the user is viewing the page. Free-host cold-start delays still apply. This is a home-screen web app, not an App Store or Play Store listing.

Opening the installed app on a phone shows a full-body panther sliding in from off-screen without bounce or rotation, then revealing the school logo and title. It clears after about 1.7 seconds without waiting for data. Regular browser visits and desktop windows do not show it; reduced-motion preferences skip it entirely. This runs after the phone's own native launch screen, which the website cannot animate or replace.

## Run

Requires Node.js 22 or later (Node.js LTS recommended).

```sh
npm ci
npm run build
npm run dev
```

The server listens on port 3000, or the `PORT` environment variable. Run `npm test` for parser, date-window and refresh/fallback tests, plus JavaScript syntax checks.

## Content

Initial intramural schedules and tryouts are illustrative sample data. Each sample event is marked individually. Replace or delete these using the editor before public use. Editing an event marks that event as school-provided; untouched sample events keep their labels. Intramurals contain no teacher field; tryouts have a required level and optional teacher.

## Edit events and tryouts

1. Start the app with `npm run dev`.
2. Open the app and click **Edit schedules** in the footer (or visit `/manage`).
3. Copy the **Editor access code** shown in Terminal into the unlock form. This code is generated at startup and changes when the app restarts. It is kept in memory in the editor page, not in browser storage. Reloading the page locks the editor.
4. Choose Events or Tryouts. Fill out the sport, date, start and end times, and location. Intramurals have optional format/grades; tryouts have level, optional teacher, Google Classroom code, and additional information. Classroom codes and notes are visible to anyone who can view the app. Click **Save event**. Use Edit or Delete beside an existing event to change it. Deletion asks for confirmation.

Changes are saved on the server and survive restarts. On macOS they live at `~/Library/Application Support/ParkdaleAthletics/schedules.json`, outside the downloaded project, so fresh downloads retain your edits. On other platforms the default is `data/schedules.local.json` (ignored by Git). Back up this file to preserve your schedules. The optional `SCHEDULES_FILE` variable overrides the storage location. Public schedule pages reload after returning to the browser tab and every minute while viewing schedules; a normal refresh also retrieves saved changes.

To reuse an editor code across restarts, configure `ATHLETICS_EDITOR_CODE` securely in your hosting environment (at least 12 characters). Do not commit codes. Codes authorize all schedule edits, so share them only with editors. For public hosting, use HTTPS and the Neon database (`DATABASE_URL`), or a persistent disk for `SCHEDULES_FILE`. Online and local schedules are separate until you transfer a backup. Edits do not sync to GitHub. Concurrent edits from stale windows are rejected; reload the list before saving again. An unreadable/corrupt save produces an error rather than silently resetting the schedule.

## TDSB scores and upcoming games

The third tab requests `/api/games`. The server reads the Parkdale-filtered [TDSB schedule](https://www.tdsb.on.ca/sports/sportsresults/Mode/Schedule/ShowAll/1/EducationUnitId/5550), parses its HTML and caches successful reads for 15 minutes. Failed reads are retried after 5 minutes; simultaneous requests share a refresh. The page checks every 15 minutes while the games tab is open. The public refresh panel has been removed. Manual checks remain available through the API, with a one-minute cooldown. The API accepts `/api/games?refresh=1` for the same manual check. Concurrent requests share one fetch. Connection diagnostics remain available in the API; the public hub shows only a compact source link beneath the calendar.

Only Parkdale (school ID 5550) games are included. Reported scores cover today back through 14 calendar days ago, newest first. Upcoming games without scores cover the remainder of today through 14 days ahead, soonest first. All date windows and same-day times use America/Toronto, including daylight saving changes. A past game without a score is counted as unreported, never invented as a zero or shown as upcoming. Both teams must have numeric scores for a result to be displayed.

If live access fails, the app uses the parsed user-provided TDSB snapshot in `data/tdsb-snapshot.json`, or the last successful live response in memory. The interface identifies its source, import/retrieval time and refresh failures. Snapshot import time is not the original page retrieval time, which is unknown. Date filtering still advances with the actual date, so an old snapshot eventually shows no current games. The app never substitutes demonstration scores.

For reproducible offline checks, run `TDSB_MODE=snapshot npm run dev` (macOS/Linux). No network request is made in that mode. The fixture in `test/fixtures` contains only the scoreboard fragment, not hidden form state or scripts from the uploaded page.

Live retrieval still needs verification on a machine that can reach TDSB. The cloud workspace denied access during development. Changing source markup causes a refresh error and fallback, rather than silently showing an empty live schedule. Before deploying a public scraper, verify the source's current automated-access rules. The server respects inherited HTTP proxy settings and certificate trust.

The red and black banner includes an illustration of Parkdale’s school frontage based on the supplied photo, saved locally in `public/school-banner.png`. The top-left panther mark uses the reference-based artwork in `public/panther-background.png`. The collapsible sidebar is the sole section navigation. The main banner title uses locally hosted Montserrat; the remaining interface uses native system typography. Neither requires external font downloads. The light sidebar uses text-only navigation, and time and location details have plain text labels. Rounded cards, subtle borders, and generous spacing keep the interface clean. Navigation and content use concise labels; sample-data and saved-source notices remain visible.

## Diagnose live scores

In the app directory, run `npm run check:scores`. It requests the actual TDSB page without using the bundled snapshot or the app cache, then parses and filters it. A successful check prints `LIVE CONNECTION WORKS` and current game counts. A failed check exits nonzero and distinguishes HTTP denial/rate limits, timeout, DNS, certificate errors, other connection failures, and unrecognized page markup. It does not disable TLS verification. The app API also includes safe diagnostic metadata under `refresh`, without credentials or raw upstream errors.

The cloud workspace’s network policy is separate from your Mac’s. A proxy denial here does not establish whether your Mac can fetch TDSB. Run the check on the machine that actually serves the app. If that works but the app remains in snapshot mode, stop it and run `unset TDSB_MODE` followed by `npm run dev` in the same Terminal window. TDSB must post a score before it can appear; automatic updates fetch their published page, not a live game feed.

## Publish the website

Follow [DEPLOYMENT.md](DEPLOYMENT.md) for the prepared Render Free + Neon Free setup. `render.yaml` supplies the web service settings; you must connect the hosting accounts and enter the private database connection string in Render. Production startup requires a configured editor code and persistent storage. With `DATABASE_URL` configured, events are stored in Neon instead of a temporary server file.

Use **Download schedule backup** on your Mac’s editor and **Restore schedule backup** on the online editor to transfer your events and tryouts. Restore requires the editor code, validates every event, asks for confirmation and replaces both sections. Keep a backup before restoring. Source code being on GitHub does not mean a public site has been deployed.

## Neon project services

See [NEON_SETUP.md](NEON_SETUP.md) for the linked project, provisioning commands, pulled variables, optional AI notice drafting, Realtime schedule subscriptions and the live `npm run check:neon` verification. Build with `npm run build` before `npm start`. Local `.env.local` / `.env` files load automatically and remain ignored by Git. The cloud setup is currently blocked before authentication by its Neon network policy; no remote service verification is claimed.

Interface motion is limited to user-triggered section/filter changes, button presses, fine-pointer card hovers, and editor feedback. Automatic schedule and score refreshes do not replay entry animations. Card entry uses short transform/opacity animations capped at six visible items; all optional motion honors reduced-motion settings. The launch panther holds its final height while fading out.

## Updating scores when TDSB blocks automated requests

In the protected editor, expand **Update TDSB scores & games**. Save the official Parkdale-filtered schedule in your browser as an HTML file, then import it. Only parsed Parkdale game data is stored; the uploaded HTML, scripts, cookies and hidden form fields are not retained or executed. Imports are labeled **Imported TDSB page · Not live**. Importing a page does not repair or bypass an HTTP 403. Automatic retrieval remains enabled and retries later.

Successful live fetches and official-page imports persist in a separate `parkdale_scores` table in Neon, surviving app restarts and deployments. Existing events and tryouts are untouched. Without a database, score storage uses a separate local file (`SCORES_FILE` overrides it; macOS defaults to `~/Library/Application Support/ParkdaleAthletics/scores.json`). The bundled October snapshot is only a last resort. Storage failures are visible, and invalid imports preserve previous results. Date windows still advance daily in Toronto time, so an old backup does not imply that no current games exist.

Import confirmation is shown beside the upload form with the source file's earliest/latest game dates, the active date windows and any unreported-score count. An import invalidates older in-flight refresh results; storage writes are serialized so an older refresh cannot replace it. Open scores tabs are notified within the browser, and returning to the page or selecting Scores & games rechecks saved results without forcing a new TDSB scrape. The confirmation links directly to `/?view=scores`.

## Game hub, calendar and venue maps

Scores & games features the most recent **scored** game (falling back to the most recent record when no scores exist), next genuinely future game, and a month calendar of **all** saved games. The recent card uses the actual reported score for the dated game shown; unreported games remain in the calendar. Missing scores are never invented, and a past game is never labeled as the next game. Older featured games are clearly dated and marked. The API's two-week score/upcoming arrays remain available, while the hub and calendar can display games outside those windows.

The calendar opens on the next game's month, or the latest saved game's month when no future game exists. Month arrows, Today/Latest buttons, and day selection show all games on a day. Selecting a venue opens an accessible dialog with a Google map loaded on demand and an external Maps link. No API key or device-location access is required. External map tiles depend on Google/network access; the link remains available. Other venues use the published venue name with Toronto context, so students should confirm ambiguous venue names with their coach.

Home treatment is based on the **actual venue**, not team ordering: a Parkdale school venue link (school ID 5550), or the equivalent Parkdale name in older saved records, gets a Home game text badge and red border. Its map points to Parkdale Collegiate Institute, 209 Jameson Avenue. Other venues are labeled Off campus rather than guessing which team is officially home. Unknown venues have no map button. These are public school venue locations; the app does not collect a student's location.

Upcoming calendar links include all saved future fixtures, even beyond the API’s two-week summary. Clicking an upcoming date moves to the correct month and selects that day. New data recentres an untouched calendar on the next game; explicit calendar navigation is preserved. If the imported file contains no future fixtures, no upcoming games are invented.

Events and tryouts both support optional additional information (up to 2,000 characters), saved with the schedule and displayed below the event details.

Events can span an inclusive start/end date range. Leave the end date blank for a single day. Times are optional; when supplied for a range, they apply each day. Editors can choose an optional sports or general event icon, including equipment drives, donations, and fundraisers. Icons appear only on the chosen event, not in sidebar navigation.

The illustrated phone installation guide is at `/setup-guide.html`, with a four-page printable PDF at `/guide/parkdale-phone-setup.pdf`. It covers Safari on iPhone, Chrome on Android, a QR link, and troubleshooting. Browser drawings are labelled illustrations. The app footer links to the guide.

Opt-in phone event reminders and information-only posts are supported. See [NOTIFICATIONS.md](NOTIFICATIONS.md) for the required Render VAPID settings, GitHub scheduler secret/variable, device permission, delivery test, and free-host timing limits. Reminders remain disabled until configured.

A one-page notification opt-in poster is available at `/notification-poster.html`, with printable PDF and high-resolution PNG downloads in `/guide/`.

Editors can use **Update TDSB scores & games → Check live TDSB connection** to test the deployed server’s connection. The result identifies snapshot-only configuration, safe connection error categories, successful live fetches and storage warnings. The existing one-minute manual-check cooldown remains in place, and failed checks keep saved results.

School account login is required before viewing the app or its schedule/game APIs. Before deploying, set ATHLETICS_SIGNUP_CODE in Render (at least 12 characters, separate from the editor code). See [ACCOUNTS.md](ACCOUNTS.md) for account creation, sessions, administrator password resets, and notification behavior on logout.
