# Kaizen '27 ambassador portal

A website that runs the campus ambassador program for Kaizen '27, the social fest of NSS IIT Delhi.

**Live site:** https://kaizen-ambassadors.vercel.app

| Guide | For |
|---|---|
| This file | What the portal does and how each person uses it |
| [DIGITALOCEAN.md](DIGITALOCEAN.md) | Moving it to your own server at `ambassadors.nssiitd.in` |

## What it's for

Students at other colleges bring people to Kaizen. Without a tool, the team has to track codes, screenshots and scores in chats and spreadsheets. The portal does it in one place:

- Students **apply** and get their login straight away. Nobody has to approve it.
- Each ambassador gets a **referral code**, such as `KZ-RIYA01`.
- People still register on **Unstop** and type that code there. The team imports Unstop's list, and the portal credits the right ambassador.
- Ambassadors send **proof** of stories, reels and posters. The team approves it.
- Points, ranks and the **leaderboard** update by themselves.

## Who uses it

| Person | How they sign in | What they can do |
|---|---|---|
| Visitor | No sign-in | Read about the program, see the leaderboard, apply |
| Ambassador | **Ambassador**, with their code or email and a passcode | See their score, get tasks, send proof, copy posters and captions |
| Reviewer | **Admin**, with their email and a passcode | Review proofs and check people in at the fest. They can't see applicants' phone numbers or the settings |
| Lead | **Admin**, with their email and a passcode | Everything |

## How it works, start to finish

1. **Apply.** A student fills in the form on the site. To stop new sign-ups, turn off **Applications are open** in **Settings**.
2. **Get the login.** Their code and passcode appear on screen at once, and no email is sent. The passcode isn't shown again, so they should save it. Anyone who applied before this change is listed under **Ambassadors > Earlier applications**, where a lead can still create their login.
3. **Share.** The ambassador signs in and shares their code. **Copy invite** gives them a ready message.
4. **Do tasks.** They open **Tasks**, do one and click **Send proof** with a link or screenshot.
5. **Review.** The team opens **Review** and approves or rejects it. Original reels need scores from two different people.
6. **Import.** A lead exports the registrations from Unstop and drops the file into **Registrations**. Importing the same list again never counts anyone twice.
7. **Check in.** At the fest, the desk marks people present in **Check-in**, which adds the attendance points.
8. **Reward.** After the fest, **Ambassadors > Download results** gives the final list with who earned what.

## Points

These are the starting values. A lead can change them in **Settings**.

| What | Points | Limit |
|---|---|---|
| Someone registers with your code | 10 | None |
| Each extra member in that team | 5 | None |
| That registration attends the fest | 10 | Once per registration |
| Instagram story | 3 | 1 a day |
| Repost of a Kaizen post or reel | 8 | 3 a week |
| Original reel | 15 to 25 | 2 a week |
| Share in a college group | 2 | 5 a week |
| Bring in a society or NSS unit | 30 | None |
| Finish all of a week's tasks | 10 | Once a week |

**Rewards:** 50 points earns a certificate. The top 10 get a certificate of excellence and a recommendation letter. The top 3 win prizes.

## First-time setup

1. Sign in as **Admin** with the login in `LOGIN.txt`.
2. In **Settings**, add the Unstop link, the WhatsApp community link and a contact line. Check the dates and points.
3. In **Settings > Add someone**, add your team. Add at least two people, because reels need two scores.
4. In **Tasks and kit**, add posters and captions. Write `{CODE}` in a caption and each ambassador sees their own code there.
5. On Unstop, add this optional question to every competition: **Campus Ambassador code (if someone referred you)**. Check that your organiser dashboard allows custom questions before you announce the program.

## The team's routine

| When | What | Where |
|---|---|---|
| Monday | Add the week's tasks, with a due date and "Counts toward the weekly bonus" | Tasks and kit |
| Monday | Copy last week's top 3 for Instagram | Overview |
| Daily | Export each competition from Unstop and import the full list | Registrations |
| Daily | Sort out flagged codes and code claims | Registrations |
| Daily | Clear the queue. Anything older than 48 hours is marked | Review |
| Evening | Copy tonight's nudge into WhatsApp | Overview |
| At the fest | Mark people present | Check-in |
| After | Check the top 10 by hand, then download the results | Ambassadors |

## Common questions

**Someone forgot their passcode.** Open **Ambassadors > Manage > Hold for a new passcode**, then send them the message.

**Someone registered but forgot the code.** The ambassador uses **Someone forgot your code?** on their score page. You can accept it only if the code was left empty on Unstop.

**A code was misspelt.** The portal flags it and suggests who it might be. It never credits a misspelt code by itself.

**An ambassador is cheating.** Repeated screenshots and people using their own code are flagged. Use **Manage** to warn or remove someone, or to take off points.

**Why is a score what it is?** Every change in points is kept as its own entry and can't be edited or deleted, even from the database. Corrections are added as new entries.

**When does a week start?** Monday, India time.

## Privacy

- The portal holds names, emails and phone numbers. Give logins only to people who need them, and turn off access when they leave.
- Never share `LOGIN.txt`, `.env.portal` or the database address.
- `.env.portal` holds the key every passcode depends on. **Keep a safe copy.** Without it, a move to another server breaks every login.
- After the fest, delete the applicants' data once the certificates are out.

---

## For whoever works on the code

It's a small Node server, a PostgreSQL database and one web page. It has no framework and no build step.

**Try it on your computer** with made-up people. Nothing is kept. You need Node 24.

```powershell
npm install
```
```powershell
npm run dev
```

Open http://localhost:4327. Every passcode is `KAIZEN27`: `lead@example.com`, `reviewer@example.com` or `KZ-DEV02`.

**Run the tests** before sharing a change:

```powershell
npm test
```

**Put a change on the live site:**

```powershell
npx vercel deploy --prod
```

| Path | What it holds |
|---|---|
| `web/index.html` | All the screens |
| `web/a/` | Fonts and pictures |
| `server/core.js` | Every rule: logins, limits, scoring, imports |
| `server/migrations/` | The database tables. Add a new numbered file for each change, and never edit one that has already run |
| `api/index.js`, `vercel.json` | Used only by the free hosting on Vercel |
| `deploy/` | Used only by your own server: install, backup and move |
| `dev/` | The preview, the tests and the demo builder |
| `demo-site/` | The demo with made-up data. Built by `npm run demo`, so don't edit it by hand |
| `archive/` | Earlier versions, no longer used |

If you add a file to `server/migrations/`, update the live database before you deploy: set `DATABASE_URL` to the `DATABASE_URL_UNPOOLED` value and run `npm run setup-db`. On your own server this happens by itself.

**Working with a friend:** use a private GitHub repository. `.gitignore` already keeps the private files and Unstop exports out of it.
