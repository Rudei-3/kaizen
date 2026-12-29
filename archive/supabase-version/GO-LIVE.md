# Kaizen '27 ambassador portal: going live on Supabase

| Part | Where it runs |
|---|---|
| Data: people, registrations, points | Supabase Postgres, in a private `portal` schema |
| Rules, logins and scoring | Supabase Edge Function `api` |
| Proof screenshots | Supabase Storage, private `proofs` bucket |
| The page people open (`web/`) | Cloudflare Pages |

## Try it first

```powershell
npm install
```
```powershell
npm run dev
```

Open http://localhost:4327. The people are made up and nothing is kept. The passcode for every demo account is `KAIZEN27`:
`lead@example.com`, `reviewer@example.com`, or `KZ-DEV02` for an ambassador.

## Put it online (about 20 minutes)

1. Create a project at supabase.com. Pick the Mumbai region and save the database password.
   Copy the **project ref**: the part before `.supabase.co` in your project's URL.
2. In this folder, sign in and connect to the project:
   ```powershell
   npx supabase login
   ```
   ```powershell
   npx supabase link --project-ref YOUR-PROJECT-REF
   ```
3. Create the tables:
   ```powershell
   npx supabase db push
   ```
4. Create the secrets file. It prints **your first login**, so save that:
   ```powershell
   npm run secrets -- you@example.com
   ```
   Open `supabase/.env` and set `SITE_URL` to the address you'll use in step 6, such as `https://kaizen-ambassadors.pages.dev`. Then:
   ```powershell
   npx supabase secrets set --env-file supabase/.env
   ```
5. Publish the function:
   ```powershell
   npx supabase functions deploy api --use-api
   ```
6. Put your project ref in `web/config.js`, then publish the page:
   ```powershell
   npx wrangler login
   ```
   ```powershell
   npx wrangler pages project create kaizen-ambassadors --production-branch main
   ```
   ```powershell
   npx wrangler pages deploy web --project-name kaizen-ambassadors --branch main
   ```
   If Cloudflare gives you a different address, correct `SITE_URL` and run the `secrets set` command again.
7. Sign in with the login from step 4. Under **Settings**, fill in the fest dates, Unstop link and WhatsApp invite, and add your reviewers.
   Original reels need scores from two different people.

Do a full trial before you announce it: apply, select yourself, sign in on a phone, send a proof, approve it, and import a small Unstop file.
Then set the trial person to Removed.

## Sending logins

Out of the box no email is sent. When you select someone, the portal shows their login message with a **Send on WhatsApp** button.
The passcode is shown once. If someone forgets theirs, open **Ambassadors > Manage > Make a new passcode**.

For automatic emails, make a Resend account, verify a domain you own, fill in `RESEND_API_KEY` and `MAIL_FROM` in `supabase/.env`,
and run the `secrets set` command again.

## On Unstop

Add this optional question to every competition: **Campus Ambassador code (if someone referred you)**.
Check that your organiser dashboard allows custom questions before you announce the program.
If it doesn't, ambassadors can use **Someone forgot your code?** and you accept the claim after the next import.

## Every day

| When | What | Where |
|---|---|---|
| Monday | Add the week's tasks with a due date and "Counts toward the weekly bonus" | Tasks and kit |
| Monday | Copy last week's top 3 for the Instagram story | Overview |
| Daily | Export each competition from Unstop and import the full list | Registrations |
| Daily | Clear flagged codes and claims | Registrations |
| Daily | Clear the queue. Anything older than 48 hours is marked | Review |
| Evening | Copy tonight's nudge into WhatsApp | Overview |
| At the fest | Mark registrations present at the desk | Check-in |
| After | Check the top 10 by hand, then download results with rewards | Ambassadors |

## Working on the code together

| File | What it holds |
|---|---|
| `supabase/functions/api/core.js` | Every rule: logins, caps, scoring, imports |
| `supabase/functions/api/index.ts` | Connects the rules to Supabase |
| `supabase/migrations/` | Tables. Add a new file for each change, never edit one that has been pushed |
| `web/index.html` | All the screens |
| `demo-site/` | The view-only demo. Built by `npm run demo`, so don't edit it by hand |
| `archive/google-sheets-version/` | The earlier Google Sheets version, no longer used |

Run the tests before sharing a change:

```powershell
npm test
```

Share code through a private GitHub repository. `supabase/.env` and Unstop exports are kept out of it by `.gitignore`.
Send secrets to each other privately, never through the repository.

## How it decides

- A registration counts once per competition and leader's email. Importing the same list again changes nothing.
- A team is credited through its leader's code. If the leader left it empty, a teammate's code is used.
- A misspelt code is flagged with a suggestion and is never credited by itself. Your decision survives later imports.
- The attendance bonus is paid once per registration, so a team earns it once.
- `points_log` can't be edited or deleted, even in the Supabase dashboard. Corrections are new rows, so every score can be explained.
- Weeks run Monday to Sunday, India time.

## Limits to know

- Supabase pauses free projects that go unused for about a week. Open the dashboard to wake it, and check it's awake before you announce.
- Check Supabase's current free storage limit. Screenshots are shrunk before upload to save space.
- Download the results regularly as a backup.
- Anyone you add to the Supabase project can see phone numbers. Give reviewers a portal login instead.
