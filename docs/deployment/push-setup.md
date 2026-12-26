# Push alerts setup — click by click

Written in simple English. **You** make the keys and paste the secret. **I** never see your secret.

**Goal:** the phone shows an alert (even when Chrome is closed) when a business gets a new enquiry or an enquiry gets a reply.

**Time:** about 30 minutes, and a real phone.

> An alert is a **help, not a promise**. Some phones delay it, and a person who taps **Block** gets nothing. The Home banner and the phone call stay as they are.

---

## What you need to know first

| Item               | What it means                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The keys           | Two long texts, a **public** key and a **private** key. The browser's push service trusts alerts that are signed with the private key. The public key is not a secret (the website reads it).                 |
| The private key    | **A secret.** It goes **only** into the Render settings and your password manager. Never in Git, in a chat, in a screenshot or in an email.                                                                   |
| The subject        | A contact address that the push services can see. **Not your personal email.** Use the address of the website: `https://commodity-marketplace-web.onrender.com` (it must start with `https://` or `mailto:`). |
| If the keys change | **Every phone must turn alerts on again.** Alerts saved with the old key stop working. So keep the keys safe in the password manager and do not make new ones without a reason.                               |
| HTTPS only         | Alerts work only on the live website (HTTPS), not on the Wi-Fi address of `npm run dev:lan`.                                                                                                                  |
| Without keys       | The server says "push is off" and the website shows **no** Alerts banner. Nothing breaks. So it is safe to put the code live **before** the keys.                                                             |

## The order (important)

1. **Neon first:** add the new table (Part A).
2. **Push the code.** Render deploys by itself. Push is still off (no keys).
3. **Make the keys** (Part B) and put them in Render (Part C). Render restarts the API.
4. **Check** that the server says push is on (Part D).
5. **Test on an Android phone** (Part E).

---

## Part A — The table on Neon

New table: `push_subscriptions` (one migration, `..._push_subscriptions`). It only **adds** a table. Same steps as in `neon-postgresql-setup.md`:

1. Open a **new** terminal window and run:

```bash
cd ~/lab/Commodity-marketplace-project/backend
```

2. Check that you are talking to Neon (this prints only the host names):

```bash
set -a; . ./.env.neon; set +a; echo "app:     $(echo "$DATABASE_URL" | sed 's/.*@//; s/[/?].*//')"; echo "migrate: $(echo "$MIGRATE_DATABASE_URL" | sed 's/.*@//; s/[/?].*//')"
```

Both lines must end with `.neon.tech`. If you see `localhost`, **stop**.

3. Add the table:

```bash
npm run db:deploy
```

**You should see:** the migration `..._push_subscriptions` applied, then "All migrations have been successfully applied".

4. Check:

```bash
npm run db:check
```

**You should see:** "No difference detected."

5. Close the terminal window.

---

## Part B — Make the keys (on your PC)

1. In a **new** terminal window:

```bash
cd ~/lab/Commodity-marketplace-project/backend
```

2. Make the keys:

```bash
npx web-push generate-vapid-keys
```

It prints a **Public Key** and a **Private Key**.

3. Copy **both** into your **password manager**, with clear names: `PUSH public key` and `PUSH private key`.
4. Clear the screen and close the window, so the private key is not left on the screen:

```bash
clear
```

**Do not paste the private key anywhere else**, and do not send it to me.

---

## Part C — Put the settings in Render

1. Open the Render dashboard → the **API** service (`commodity-marketplace`) → **Environment**.
2. Click **Add Environment Variable** three times and add:

| Key                 | Value                                                  |
| ------------------- | ------------------------------------------------------ |
| `VAPID_PUBLIC_KEY`  | the **public** key from the password manager           |
| `VAPID_PRIVATE_KEY` | the **private** key from the password manager (secret) |
| `VAPID_SUBJECT`     | `https://commodity-marketplace-web.onrender.com`       |

3. Click **Save changes**. Render restarts the API by itself (about 1 to 3 minutes). Wait until the **Events** tab says the deploy is **Live**.

> All three, or none. If you set only one or two, or a key has a wrong letter, the API **refuses to start** and the log says which setting is wrong (it never prints the value). Fix the setting and save again.

**The static site needs no new setting.** The website gets the public key from the API.

---

## Part D — Check that push is on (no secret needed)

Open this address in any browser:

```
https://commodity-marketplace.onrender.com/api/v1/push/config
```

**You should see:** `"enabled":true` and a long `publicKey`. If you see `"enabled":false`, the three settings are missing or not saved. Also check that the website serves the worker:

```
https://commodity-marketplace-web.onrender.com/sw.js
```

**You should see:** a short JavaScript text that starts with "The service worker of the push alerts" (not the home page of the website).

---

## Part E — Test on a real Android phone

Use **Chrome on Android**, on the live website, with a **business account** (to receive) and **another account** (to send).

1. Open the live website on the phone and log in as the **receiver**. On **Home** a slim **Alerts** banner appears under the Enquiries banner (if it does not, see the table below).
2. Tap **Turn on**. Chrome asks to allow notifications. Tap **Allow**. The banner goes away.
3. Open **My account**. The **Alerts** row shows **On**. Tap **Send me a test alert**. An alert should appear on the phone. Tap it: the website opens.
4. **Close Chrome** completely (swipe it away from the recent apps).
5. From **another account** (another phone or a computer), send an **enquiry** to the receiver's stock. Within a few seconds the phone shows **"City Sweets wants 20 Litre Milk"** (your names). Tap it: the enquiry opens.
6. Reply to that enquiry from the receiver's account. The **sender's** phone (turn alerts on there too) shows "... replied to your enquiry about Milk".
7. Turn the switch **Off** in My account. Send another enquiry: **no alert** comes.
8. Turn it **On** again, then **log out**. Send another enquiry: **no alert** comes to this phone (the device was removed at logout).
9. Write down the **phone model** and what you saw, and tell me.

---

## Common problems

| What you see                                         | Why, and what to do                                                                                                                                                                                                                                               |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No Alerts banner on Home                             | The server has no keys (Part D says `false`), or the browser cannot do push, or you tapped **Not now** (it hides for 7 days: clear the site data of the website to see it again), or the phone has alerts **on** already, or Chrome has **blocked** this website. |
| My account says "Alerts are blocked in your browser" | Chrome: tap the lock icon next to the address → **Permissions** → **Notifications** → **Allow**. Then reload.                                                                                                                                                     |
| My account says "This browser cannot show alerts"    | Use Chrome on Android, or a desktop browser. An iPhone cannot (yet).                                                                                                                                                                                              |
| The test alert says "not turned on"                  | This phone is Off. Turn the switch On first.                                                                                                                                                                                                                      |
| The test alert works but real alerts do not come     | Check the phone's own settings: Android **Settings → Apps → Chrome → Notifications** is allowed, **Do not disturb** is off, and **battery saver** does not stop Chrome. On Xiaomi, Oppo, Vivo and some other phones, switch off the battery limit for Chrome.     |
| Alerts come very late                                | The phone is saving battery. Same fix as above. It is a limit of some phones, not of our site.                                                                                                                                                                    |
| The API does not start after Part C                  | The log says which `VAPID_...` setting is wrong. All three must be set, the keys must be copied without spaces, and the subject must start with `https://` or `mailto:`.                                                                                          |
| After you change the keys nobody gets alerts         | Alerts saved with the old keys do not work. Each person must turn alerts **Off and On** again.                                                                                                                                                                    |

**To see if devices are saved** (safe, no secret in the answer), on your PC, in the window of Part A (before you close it):

```bash
psql "$MIGRATE_DATABASE_URL" -c "select count(*) as devices, count(*) filter (where \"lastFailureAt\" is not null) as failed from push_subscriptions;"
```

---

## When you are done

Tell me: the phone model, whether the alert came with Chrome closed, whether a tap opened the enquiry, and whether Off and logout stopped the alerts. I will write it in the plan.
