# FitAI Coach

A fitness tracker with an AI assistant, guided workouts, food history and
progress charts. Built with Next.js, Supabase and Google Gemini.

## Setup

Requires Node.js 22.12 or newer and npm 11.

1. Install packages: `npm ci`
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Run the SQL in `supabase/migrations` in the Supabase SQL editor.
4. In Supabase, add `<your site>/auth/callback` to the allowed redirect URLs.
5. For real emails, follow `supabase/EMAIL_SETUP.md`.
6. Start the app: `npm run dev`

To put it online, follow `DEPLOY.md`.

## Database

The app reads and writes Supabase from the browser, so every table must have
row-level security that limits users to their own rows.

| Table | Purpose |
| --- | --- |
| `profiles` | Profile and daily targets |
| `meals` | Food log with ingredients, as JSON |
| `water_logs`, `weight_logs` | Water and weight |
| `activities` | Activities and workout sessions |
| `workout_exercises`, `workout_sets` | What was done in a workout |
| `workout_plans` | Saved plans |

The migrations here add `workout_plans` and tighten access rules. The other
tables were created directly in the project's database, so a new project needs
them first.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests |

## Notes

- Two-factor authentication uses authenticator apps. Pages, AI routes and the
  database all require the code once an account turns it on. If a user loses
  every authenticator, an admin must check their identity and remove the factor
  in Supabase.
- Workouts in progress are kept in the browser, per account, until saved.
- Exercise drawings come from joint positions in `lib/workout/exercises.ts` and
  `more-exercises.ts`; `body.ts` draws the body, `muscles.ts` chooses the
  highlighted focus areas and `guide.ts` the instructions.
- The AI limit in `app/api/chat` (15 messages a minute, 200 a day per user) is
  counted per server instance.
- Meal photos are made smaller in the browser, sent to Gemini through
  `app/api/meal-photo` (6 a minute, 50 a day per user) and never stored. The
  weight, fiber, sugar, sodium and saturated fat of each food are kept in the
  `ingredients` column of `meals`.
- Workout plans: `app/api/workout-plan` asks Gemini to choose from the
  library only (`lib/workout/plan-rules.ts` checks the answer and makes a plan
  by rules when the AI fails or is offline). What counts as a home exercise is
  in `lib/workout/home.ts`. Plans are saved as `workout_plans` rows, one per day.
- The app can be installed. `node scripts/make-icons.mjs` draws every icon and
  iPhone launch screen; `lib/pwa.ts` lists the launch screens.
- Offline: `public/sw.js` keeps the app's code and empty pages (production
  builds only; change its cache names when its rules change). `lib/offline`
  keeps a copy of the user's records in IndexedDB, answers reads from it without
  a connection, and sends waiting entries later. New tables must be added to
  `TABLES` there. Logging out removes everything. AI features need a connection.
- Phone rules, such as 44 px buttons and safe areas, are at the end of
  `app/fitai-stitch-theme.css`.
- Use npm 11 when changing dependencies: npm 9 removes `libc` fields from the
  lockfile.
