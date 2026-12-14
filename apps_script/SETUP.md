# Cloud Automation Setup (Google Apps Script)

This runs **100% in Google's cloud** (daily at **8:00 AM IST**) so your laptop does **not** need to be open.

## Step 1: Add the Script to Your Google Sheet
1. Open your [Job & Placement Tracker](https://docs.google.com/spreadsheets/d/1klockYUz3i-FNlEX0WYBCOGZarrZTSItbTTN2csoud0/edit) Google Sheet (signed in as `avikgangopadhyay695@gmail.com`).
2. Click **Extensions → Apps Script**.
3. Delete any starter `myFunction()` code and paste the contents of [`Code.gs`](file:///c:/Users/avikg/Desktop/all/Projects@AI/Antigravity/Jobs/apps_script/Code.gs).
4. Click **Save** (Ctrl+S).

## Step 2: Test & Enable the Daily 8:00 AM Trigger
1. In the Apps Script toolbar dropdown (next to **Debug**), select **`sendTestPush`** and click **Run**.
   - Google will ask you to authorize permissions (Gmail, Sheets, Calendar, External Requests). Click **Review permissions → Advanced → Go to ... (unsafe) → Allow**.
   - You should receive a **"Cloud Notifier Active!"** push notification on your phone.
2. Next, select **`setupDailyTrigger`** in the dropdown and click **Run** once.
   - That installs the daily **8:00 AM IST** cloud trigger.

## Step 3: Forward Job Alerts from Your Other 3 Inboxes
Because Apps Script reads `avikgangopadhyay695@gmail.com`'s Gmail, set up a quick auto-forward filter in **`2330149@kiit.ac.in`** and **`avikgangulyoff@gmail.com`**:
1. Open Gmail **Settings → See all settings → Forwarding and POP/IMAP → Add a forwarding address** → add `avikgangopadhyay695@gmail.com` and confirm the verification link.
2. Create a **Filter** matching:
   - `from:(joinsuperset.com OR techjapan.work OR unstop.news OR unstop.com)`
   - Action: **Forward it to `avikgangopadhyay695@gmail.com`**
