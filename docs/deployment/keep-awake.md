# Keep the API awake in the day (free plan)

Written in simple English.

## The problem

On Render's free plan, the API **goes to sleep after 15 minutes** with no visitor. The next visitor waits up to **about a minute** while it wakes. Before this fix, the website then said "Cannot connect to the service".

## The fix (two parts)

| Part                                | What it does                                                                                                                                                                                                                                                          | Where                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **1. A call every 10 minutes**      | A free web service on the internet opens our health address every 10 minutes, from **7:00 to 22:59 India time**. The API never reaches 15 minutes of quiet, so it does not sleep in the day. The health address **does not touch the database**, so Neon is not used. | cron-job.org (this guide)    |
| **2. A friendly website** (in code) | When the website opens, it wakes the API at once. If the API is still asleep (at night), the website shows **"The service is waking up. This can take up to a minute."** and **tries again by itself** for about 2 minutes. Only reads are repeated, never a save.    | `frontend/src/api/client.ts` |

Part 2 also helps at night (22:59 to 7:00), when the API sleeps on purpose.

## Cost check

- About 96 calls a day, about 3,000 a month. Very small.
- Render free gives 750 hours a month. We have **one** free API service, so even 24 hours a day is 744 hours. We are inside the limit either way.
- Neon: not touched by the health address. Neon still sleeps after 5 minutes by itself. When a real user comes, it wakes in 1 or 2 seconds.

## Part A — Set up cron-job.org

cron-job.org is a free service that opens an address on a schedule. The screens may look a little different from this text. The words (Title, URL, schedule, time zone) stay the same. If a screen is different, send me a screenshot.

1. Open https://cron-job.org and create a free account. **You** do this step (email and password). Keep the password in your password manager.
2. After login, open **Settings** (or your account page) and set the **Time zone** to **Asia/Kolkata**. This is important. Without it, "7 to 22" would mean the wrong hours.
3. Click **Create cronjob**.
4. Fill in:
   - **Title:** `Keep API awake`
   - **URL:** `https://commodity-marketplace.onrender.com/api/v1/health`
   - **Execution schedule:** choose **User-defined** (or "Custom"), then:
     - Days of month: **every day**
     - Months: **every month**
     - Days of week: **every day**
     - **Hours: 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22**
     - **Minutes: 0, 10, 20, 30, 40, 50**
   - Leave the request method as **GET**. No body, no headers.
   - **Request timeout:** the largest value it allows (the first call may be slow while the API wakes).
   - Do **not** turn on "notify on failure" for now. One slow wake-up call would send you an email every morning.
5. Make sure the job is **enabled**, then click **Create**.
6. Open the job and click **Test run**. The result should show **status 200**. If you see 502 or a timeout, wait one minute and test again (the API was asleep and is waking).

## Part B — Check that it works

1. In cron-job.org, open the job's **history**. After 30 minutes you should see calls every 10 minutes with status **200**.
2. The next day at about 8:00, open the website on a phone that has not used it. It should open at once, with no "waking up" note.
3. At night (after 23:00), wait 20 minutes, then open the website. You should see the **"waking up" note** and then the page loads by itself. This proves part 2.

## Changing the hours later

Change the **Hours** list in the job. Example: to run all night too, choose all hours 0 to 23.

## Known limits

- cron-job.org is a separate service. If it is down, the API may sleep in the day. The website's "waking up" note and the automatic retry still protect the user.
- Render can restart the API at any time (a new version, or a normal restart). Then the first visitor waits a short time. This is normal.
- We did **not** read Render's rules about keep-alive calls in detail. Many people do this, but check Render's current terms if you worry.
- When we move to a **paid** Render plan, the API does not sleep. Then **delete the cron-job.org job**. The website retry can stay.
