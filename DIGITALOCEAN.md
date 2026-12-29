# Moving the portal to DigitalOcean

This moves the portal from the free hosting to the server that runs `nssiitd.in`, at **https://ambassadors.nssiitd.in**. Everyone keeps their code, passcode, points and screenshots.

The install, move, backup and restore steps were rehearsed on a throwaway Ubuntu 24.04 system with made-up data. The real server, the web address and HTTPS were not, so read each result before you go on.

## What you need

- Access to the DigitalOcean account that has the server and the `nssiitd.in` domain
- A login on the server that can use `sudo`. Below, replace `USER` with it
- This folder, with its private `.env.portal` file
- Access to the Vercel account that runs the portal now

Commands marked **On your laptop** go in PowerShell, opened in this folder. Commands marked **On the server** go in the window where you ran `ssh`.

---

## Part 1: Install it

The current site keeps working through all of Part 1 and Part 2.

**1. Take a snapshot.** In DigitalOcean, open your Droplet and take a snapshot under its backups section. If something goes wrong, your other websites can be put back. Check the memory too: if the server has 1 GB or less and is already busy, resize it first.

**2. Add the web address.** In DigitalOcean, open **Networking > Domains > nssiitd.in** and add a record:

| Type | Hostname | Points to |
|---|---|---|
| A | `ambassadors` | your server, `159.65.152.227` |

**3. Pack the code.** On your laptop:

```powershell
tar -czf kaizen.tgz server web deploy package.json package-lock.json
```

**4. Copy it to the server.** On your laptop:

```powershell
scp kaizen.tgz USER@159.65.152.227:
```

**5. Connect to the server.** On your laptop:

```powershell
ssh USER@159.65.152.227
```

**6. Unpack and install.** On the server, with your own email in place of `you@example.com`:

```bash
mkdir -p kaizen && tar -xzf kaizen.tgz -C kaizen
sudo bash kaizen/deploy/setup.sh ambassadors.nssiitd.in you@example.com
```

It ends with **The portal is running** and prints a first login. Save that login; you need it only until the move.

The script adds its own user, database, service and nginx site. It doesn't edit your other websites, and it uses its own copy of Node.

## Part 2: Turn on HTTPS

Do this before anyone signs in. On the server:

```bash
sudo certbot --nginx --redirect -d ambassadors.nssiitd.in
```

If `certbot` isn't found, install it and run the command again:

```bash
sudo apt install certbot python3-certbot-nginx
```

Open https://ambassadors.nssiitd.in. You should see the portal with a padlock and an empty leaderboard. **Don't go on until this works.**

If certbot says it can't find the address, the record from step 2 hasn't spread yet. Wait a while and try again.

## Part 3: Move the data

Pick a quiet time, and do these steps one after another.

**1. Close applications on the new site.** Sign in there with the login from Part 1, open **Settings**, turn off **Applications are open** and save. This stops anyone applying before the real data arrives. The move brings back the setting from the old site.

**2. Get the old database address.** In Vercel, open **Storage > kaizen-portal-db > Open in Neon** and click **Connect**. Turn **Connection pooling** off and copy the address that starts with `postgresql://`. Treat it like a password.

**3. Get the secret key.** Open `.env.portal` in this folder and copy the long value after `PORTAL_SECRET=`.

**4. Send visitors to the new site.** From here on, nobody can add anything to the old one. On your laptop:

```powershell
npx vercel deploy --prod --local-config deploy/moved.vercel.json
```

If it asks you to sign in, run `npx vercel login` first.

**5. Copy everything.** On the server:

```bash
sudo bash kaizen/deploy/move-in.sh
```

Paste the database address, press Enter, paste the secret key, press Enter. Nothing shows while you paste; that's on purpose.

It backs up the server's current data, copies every table and checks that both sides match. You should see **copied and matching** beside each table, then **Done**. If anything fails, it changes nothing and says why. The old database is only read.

**6. Check it.** At https://ambassadors.nssiitd.in:

- [ ] Your usual admin login works. It's the one from the old site; the login from Part 1 stops working
- [ ] An ambassador can sign in with their old passcode
- [ ] The leaderboard looks the same as before
- [ ] An old screenshot opens
- [ ] A new test proof can be sent and approved
- [ ] It works on a phone

**7. Update your links.** Change them on the main Kaizen site, in Instagram bios and in WhatsApp. The old link keeps forwarding people.

### If you need to go back

On your laptop, this puts the old site back exactly as it was before step 4:

```powershell
npx vercel deploy --prod
```

Anything added on the new site after the move won't be on the old one, so decide quickly.

### After two quiet weeks

Delete the Neon database in Vercel, because it still holds everyone's phone numbers. First make sure a recent backup exists on the server (see below). This can't be undone.

---

## If something stops

The scripts say **STOPPED** and give the reason.

| Message | What to do |
|---|---|
| nginx is not installed here | You're probably on the wrong server |
| Port 4100 is already used by another app | Ask whoever runs the server what uses it |
| nginx already has a configuration error | Another website's settings are broken. Run `sudo nginx -t` to see which |
| Less than 1.5 GB of disk is free | Free some space or resize the server |
| password authentication failed | The database address was copied wrongly. Copy it again from Neon |
| The two portals are on different versions | Install the same code on both. Usually that means repeating Part 1, steps 3 to 6 |
| This server already has ambassadors or registrations | Someone used the new site first. If those entries don't matter, run the command again with ` --replace` at the end |

If the site shows an error page, run this on the server and read the last lines:

```bash
sudo journalctl -u kaizen-portal -n 50
```

---

## Looking after it

| To | On the server |
|---|---|
| See if it's running | `systemctl status kaizen-portal` |
| Read recent errors | `sudo journalctl -u kaizen-portal -n 50` |
| Restart it | `sudo systemctl restart kaizen-portal` |
| Back up now | `sudo /opt/kaizen-portal/backup.sh` |

| What | Where on the server |
|---|---|
| Portal | Service `kaizen-portal`, in `/opt/kaizen-portal` |
| Data | PostgreSQL database `kaizen_portal` |
| New proof screenshots | `/var/lib/kaizen-portal/files` |
| Settings and secret key | `/etc/kaizen-portal.env` |
| Backups | `/var/backups/kaizen-portal` |

### Updating the code

Repeat Part 1, steps 3 to 6. Logins and data stay. The script backs up first, and goes back to the previous version if the new one doesn't start.

### Backups

A backup runs every night at 3:30 and is kept for 14 days. Backups sit on the same server, so copy one somewhere else each week or turn on DigitalOcean's own backups. They contain phone numbers, so keep them private.

**Restoring a backup replaces all current data.** See what you have with `sudo ls /var/backups/kaizen-portal`, then put the chosen name in place of `CHOSEN`:

```bash
sudo systemctl stop kaizen-portal
cd / && sudo -u postgres dropdb kaizen_portal && sudo -u postgres createdb -O kaizen kaizen_portal
sudo cat /var/backups/kaizen-portal/CHOSEN.dump | sudo -u postgres pg_restore --no-owner --role=kaizen -d kaizen_portal
sudo tar -xzf /var/backups/kaizen-portal/CHOSEN-files.tgz -C /var/lib/kaizen-portal
sudo systemctl start kaizen-portal
```

### Sending login emails automatically (optional)

Until you set this up, the portal shows each login message for you to send on WhatsApp.

1. Make a Resend account and verify `nssiitd.in` by adding the DNS records it gives you.
2. Run `sudo nano /etc/kaizen-portal.env`, remove the `#` before `RESEND_API_KEY` and `MAIL_FROM`, and fill them in.
3. Run `sudo systemctl restart kaizen-portal`.

### Limits to know

- The portal shares the server with your other websites. If the server goes down, they all do.
- Anyone with `sudo` on the server can see phone numbers. Give reviewers a portal login instead.
