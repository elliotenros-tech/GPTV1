# Enable event reminders

The code is ready for opt-in Web Push, but delivery stays disabled until the following hosting settings are supplied. No AI credits are needed. Subscriptions are stored privately in Neon; they are not accounts and do not require names, email addresses or location tracking.

## One-time setup

1. In the latest downloaded project folder, run `npm install`, then `node scripts/create-notification-keys.js`.
2. In **Render → parkdale-athletics → Environment → Edit**, add all four generated values: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and `NOTIFICATIONS_CRON_SECRET`. Keep the private key and cron secret private. Keep the same VAPID keys on future deploys so existing subscriptions keep working. `DATABASE_URL` must still point to Neon.
3. Save the environment settings and deploy the latest commit.
4. In **GitHub → elliotenros-tech/GPTV1 → Settings → Secrets and variables → Actions**, add a repository **secret** named `NOTIFICATIONS_CRON_SECRET` with exactly the same value as Render. Under **Variables**, add `NOTIFICATIONS_ENABLED` with value `true`.
5. In **Actions → Event reminders**, enable workflows if prompted, and click **Run workflow** to test the check. It should return counts such as `{"sent":0,"failed":0,"due":0}` when nothing is due. No subscription keys are printed.
6. On an installed phone app, accept any **Update** banner first. Reopen the app, find **Event reminders**, tap **Turn on reminders**, and allow notifications. On iPhone this requires iOS 16.4+ and a Home Screen installation; ordinary Safari tabs cannot enable Web Push. Android Chrome supports installation and notifications. People must opt in separately on each device.

## Prove phone delivery

Create a non-sample event with a start time 65 minutes ahead in Toronto time. On the subscribed phone, close the app. Five minutes later, run the Event reminders workflow manually. The endpoint should report a sent notification and the phone should display it (subject to OS settings, network and Focus mode). Run the workflow again: it should not resend that same reminder. Remove the test event afterwards. Try **Turn off reminders** and verify future test reminders stop on that device.

A timed date-range event sends a reminder each day in its inclusive date range. Tryouts also get reminders. No reminder is sent for sample entries, information-only posts or events without a valid start time. Editing the date or start time creates a new occurrence. Turning reminders on shortly before an event does not backfill reminders outside the delivery window.

## Timing and limits

The GitHub workflow checks every five minutes and wakes Render if necessary. It is disabled until the repository variable above is set. **GitHub schedules are best-effort and can be delayed or skipped**, especially on the hour; inactive public repositories can have schedules disabled after 60 days. Free Render can take a minute to wake. The dispatcher accepts reminders up to 15 minutes late, then skips them rather than sending obsolete alerts. Web Push delivery also depends on the phone being online, notification permission, and OS settings. This is suitable for school reminders, not guaranteed exact-time or urgent alerts.

Successful deliveries are deduplicated in Neon across restarts. Transient failures retry at a later check, expired subscriptions are removed, and old receipts are cleaned up. A rare crash after sending but before confirming delivery can cause a duplicate. Subscriptions not renewed for 180 days expire on the server; reopening the app renews them. Push messages carry only the event title, time and public location. The cron endpoint requires the separate secret and cannot be used by public visitors.

You can use another trusted scheduler instead: POST to `https://parkdale-athletics.onrender.com/api/notifications/dispatch` with header `Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>` every five minutes. Never put that secret in public code, URLs, screenshots or browser JavaScript.

## Information-only events

In **Edit schedules → Events → Post type**, select **Information only — no date or time**. Enter the event title and additional information; location and icon are optional. Date and time fields disappear, and the public card shows the information without a fake date, time or reminder. Dated events can also omit their times.

## Diagnose a phone that receives nothing

Deploy the device-test update and accept any app Update banner. Open the Home Screen app on the affected phone, not a computer. Under Event reminders:

1. Confirm the button says **Turn off reminders**. Otherwise enable reminders and allow permission.
2. Tap **Test phone display**. This calls the phone's notification display directly, without the server or cron. Check Notification Centre. If no notification appears, check app permission, notification display settings and Focus mode on that phone.
3. Tap **Test server delivery**. This sends only to the subscription presented by that device; it does not broadcast or depend on an event or cron. Copy the status text if it fails. A success means the provider accepted the push, not that the phone displayed it. A local display success followed by missing server-test delivery narrows the problem to the push path or service-worker update.
4. If the app says the subscription expired or keys were rejected, turn reminders off and on again on that phone, then retry. If a server test was just sent, wait one minute before another test.
5. Only after device tests work, test a new event with a start time 70 minutes ahead in Toronto time and inspect cron-job.org's automatic-run response about 10 minutes later. Date-only posts never produce reminders. Keep the cron authorization header out of screenshots.

The device test requires the matching saved subscription and its private subscription auth value; it does not allow selecting or listing other subscribers. Tests are rate-limited and subscription details are not printed in responses.
