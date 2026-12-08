# School account access

Before deploying this change, add `ATHLETICS_SIGNUP_CODE` in **Render → parkdale-athletics → Environment**. Use a private school registration code of at least 12 characters, different from the editor code, VAPID keys and cron secret. Share the registration code only with the intended school audience. Then deploy the latest commit.

Opening the website now shows Log in and Create account. Account creation requires the school code, a username (3–32 letters, digits, dots, hyphens or underscores), and a unique password (10–128 characters). Use usernames rather than full names; the app does not ask for email addresses, birthdays or student numbers. Account creation signs the new user in. Accounts and hashed sessions persist in Neon using the existing DATABASE_URL; tables are created automatically. No schedule data is deleted or replaced.

If the registration code is missing, registration fails closed with a setup message. The code is checked only on registration, so changing it stops new accounts using the previous code without logging out existing students. The code does not prove school identity if it is shared beyond school.

Passwords use salted scrypt hashes. Random session tokens are held in HttpOnly, Secure cookies in production; only token hashes are stored in the database. Sessions last 30 days unless the user logs out. The app rechecks a session when restored from browser history, and HTML pages are not cached. Log out on shared devices. Logging out unsubscribes reminders on that device; re-enable reminders after signing back in if desired.

Pages and student data APIs require an account session. The scheduler still uses only its separate cron secret, so cron-job.org does not need a student login. Public login assets, app icons, the installation manifest, the offline page and the health endpoint remain accessible. Editor operations require both a signed-in student account and the separate editor code. A registration code never grants editor privileges.

This version uses usernames/passwords, not Google sign-in, and does not include email password recovery. An administrator can reset a forgotten password using the project script below on a trusted machine with DATABASE_URL configured. Do not send student passwords or registration codes in chat.

For local development without Neon, accounts use ACCOUNTS_FILE (default /tmp/parkdale-accounts.json). Production requires Neon or an explicitly configured persistent ACCOUNTS_FILE; Render's temporary disk must not be used to store production accounts.

To reset a password, in the latest project folder run `node scripts/reset-account-password.js USERNAME`. Type the new password when prompted (it is not displayed). The script updates that account and revokes its existing sessions. It does not reveal the previous password. Use the production DATABASE_URL for production accounts; otherwise it only affects the local account file.
