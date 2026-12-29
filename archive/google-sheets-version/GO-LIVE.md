# Kaizen '27 ambassador portal: going live

The portal runs free inside one Google Sheet. The Sheet is the database, and Google hosts the page.

## Try it first

```powershell
node dev/server.js
```

Open http://localhost:4327. The people are made up, nothing is saved and no email is sent.
The passcode for every demo account is `KAIZEN27`.

| Sign in as | Login |
|---|---|
| Team lead | lead@example.com |
| Reviewer | reviewer@example.com |
| Ambassador | KZ-DEV02 |

## Put it online (about 15 minutes)

Use a Gmail account the team controls. An IITD account may not allow pages that people outside IITD can open.
Whoever owns this account owns all the applicant data, so turn on 2-step verification.

1. Create a blank Google Sheet and name it "Kaizen 27 ambassadors". Don't share it.
2. Open **Extensions > Apps Script**. Replace everything in `Code.gs` with `apps-script/Code.gs`.
3. Click **+ > HTML** and name the file exactly `Index`. Replace its contents with `apps-script/Index.html`. Save.
4. Choose `setup` in the function menu and click **Run**. Google asks for access to Sheets, Drive and Mail.
   It also warns that the app is unverified, because you just wrote it. Choose **Advanced**, then continue.
5. The execution log shows your team login and passcode. Save it now, because it is shown once.
6. Click **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Copy the link ending in `/exec`.
7. Open the link in a private window, sign in, and fill in **Settings**: fest dates, Unstop link, WhatsApp invite, contact.
8. Add your reviewers under **Settings > Add someone**. You need at least two people, because original reels take two scores.

Do one full trial before you announce it: apply with your own second email, select yourself, sign in on a phone,
send a proof, approve it, and import a small Unstop file. Then set the trial person to Removed.

**Changing the code later:** paste the new code, then **Deploy > Manage deployments > Edit > New version**. The link stays the same.
Making a new deployment instead would give you a new link.

## On Unstop

Add this question to every competition: **Campus Ambassador code (if someone referred you)**. Leave it optional.
Check that your organiser dashboard allows custom questions before you announce the program.

If it doesn't, ambassadors can use **Someone forgot your code?** on their page. They send the registrant's email,
and you accept it once that registration has been imported.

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

## How it decides

- A registration counts once per competition and leader's email. Importing the same list again changes nothing.
- A team is credited through its leader's code. If the leader left it empty, a teammate's code is used.
- Codes ignore case, spaces and dashes. A misspelt code is flagged with a suggestion and is never credited by itself.
- Ambassadors using their own code are flagged. Your decision on a flag survives later imports.
- The attendance bonus is paid once per registration, so a team earns it once.
- Points are never overwritten. Each correction adds a row to `Points_Log`, so you can always see why a score changed.
- Weeks run Monday to Sunday, India time.

## Limits to know

- A regular Gmail account can email about 100 people a day from a script. Select ambassadors in batches.
  If an email fails, the portal shows you the passcode once so you can pass it on.
- Google shows a small notice above the page saying it was made by another user. That is normal for Apps Script.
- You can read or correct cells in the Sheet, but don't rename tabs or column headings.
- Anyone with edit access to the Sheet can see phone numbers and change scores. Give people a portal login instead.
