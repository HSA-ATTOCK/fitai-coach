# Deploying to Vercel

`vercel.json` runs the server code in Tokyo (`hnd1`), next to the Supabase
project. Change it if the database moves.

## 1. Create the project

1. Open <https://vercel.com/new> and sign in with GitHub.
2. Import `HSA-ATTOCK/fitai-coach`. Keep every build setting as it is.
3. Add these under **Environment Variables** before pressing **Deploy**:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase: Project Settings > API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The *publishable* key, never the secret one |
| `GEMINI_API_KEY` | From Google AI Studio. Mark it as sensitive |
| `NEXT_PUBLIC_GOOGLE_AUTH` | `false`, or `true` once Google login is set up |

The build fails without the first two. Names that start with `NEXT_PUBLIC_` are
visible to everyone; the Gemini key must not have that prefix. After changing
one, redeploy.

### Error emails

Errors are saved in Supabase (Table Editor, schema `private`, table
`error_reports`). To also get an email for each new error, add:

| Name | Value |
| --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | The Gmail address that sends them |
| `SMTP_PASSWORD` | A Gmail **app password** for it (Google Account > Security > App passwords). Mark it as sensitive |
| `ERROR_EMAIL_TO` | Where the emails go |

The same error is emailed at most once an hour, and at most 50 a day.

### Phone reminders

The database asks the site every 15 minutes (pg_cron) to send the reminders
that are due. It needs two keys and a shared secret.

1. On your computer, run `npx web-push generate-vapid-keys`. It prints a public
   and a private key.
2. Make a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. Add to Vercel, then redeploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | The public key |
| `VAPID_PRIVATE_KEY` | The private key. Mark it as sensitive |
| `VAPID_SUBJECT` | `mailto:` and your email address |
| `REMINDER_SECRET` | The secret. Mark it as sensitive |

4. In Supabase, SQL Editor, run this once with the same secret:
   `select vault.create_secret('THE-SECRET', 'reminder_secret');`

Never change the VAPID keys later: every phone would have to turn reminders on
again. The schedule is in `cron.job` (`fitai-reminders`); calls and answers are
in `net._http_response`.

## 2. Tell Supabase the address

Authentication > URL Configuration:

- **Site URL**: `https://your-app.vercel.app`, with no slash at the end
- **Redirect URLs**: `https://your-app.vercel.app/auth/callback`

Then follow `supabase/EMAIL_SETUP.md` for the email templates.

## 3. Check it

1. `https://your-app.vercel.app/api` says that Supabase is connected.
2. Sign up, confirm the email on your phone, and finish the setup.
3. Send a chat message and analyze a meal photo.
4. Install the app, open every page once, then try airplane mode.

Every push to `main` goes live on its own. If something breaks, use **Instant
Rollback** on the project's Deployments page.

## Good to know

- Vercel's free Hobby plan is for personal, non-commercial use.
- The AI limits are counted per server instance. Set a spending limit for the
  Gemini key in Google Cloud.
