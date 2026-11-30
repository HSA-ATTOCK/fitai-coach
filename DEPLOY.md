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
