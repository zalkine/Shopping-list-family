# Family Shopping List · רשימת קניות משפחתית

A shared family shopping list that works as a web app and can be installed on a phone's home screen (PWA). It supports Hebrew and English.

- Sign in with Google (login only: name and email, no Gmail or Drive access) or with a code sent by email.
- Optional WhatsApp bot: family members add items by sending a message, identified by their phone number.
- One shared list per family. Anyone can add items, and ticking an item's checkbox marks it as bought for everyone.
- Changes from other family members show up live.
- Bought items stay under "Bought recently" for 12 hours, so a mistaken tick can be undone.
- Plain, labeled controls ("Item" field, "Add" button, one checkbox per item), so a browser-based assistant can use it like a person.

Stack: React + Vite (frontend), Supabase (database, Google login, live updates), Vercel (HTTPS hosting). Everything below fits in the free tiers.

---

## One-time setup (about 20 minutes)

### 1. Supabase (database and login)

1. Create an account at https://supabase.com, then create a **New project** (any region near you, e.g. Frankfurt).
2. Open **SQL Editor → New query**, paste the whole file [`supabase/migrations/0001_shopping_list.sql`](supabase/migrations/0001_shopping_list.sql) and click **Run**.
3. Open **Project Settings → API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / publishable key** → `VITE_SUPABASE_ANON_KEY`
   (This key is safe to put in the web page. The database rules only let each family see its own data.)

### 2. Google sign-in

1. Go to https://console.cloud.google.com, create a project (e.g. "Family list").
2. **APIs & Services → OAuth consent screen**:
   - User type **External**. Fill in the app name and your email.
   - **Scopes:** add nothing. The default `openid`, `email` and `profile` are enough.
   - When done, click **Publish app** so it's "In production". With only these basic scopes Google does not require a review, and nobody sees the "unverified app" warning or a test-user limit.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URI: `https://YOUR-PROJECT.supabase.co/auth/v1/callback` (your Supabase URL followed by `/auth/v1/callback`)
   - Copy the **Client ID** and **Client secret**.
4. In Supabase: **Authentication → Sign In / Providers → Google**. Turn it on and paste the Client ID and secret.
5. Make sure CAPTCHA is **off**: **Authentication → Attack Protection**. (It is off by default.)

### 3. Hosting on Vercel (gives you the HTTPS address)

1. Sign in at https://vercel.com with your GitHub account. Click **Add New → Project** and import this repository.
2. Framework preset: **Vite** (detected automatically).
3. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from step 1.
4. Click **Deploy**. You get an address like `https://shopping-list-family.vercel.app`.
5. Back in Supabase, open **Authentication → URL Configuration**:
   - **Site URL:** your Vercel address
   - **Redirect URLs:** add your Vercel address too (and `http://localhost:5173` if you want to run it locally)

### 4. First use

1. Open the Vercel address and click **Sign in with Google**.
2. You aren't in a family yet, so enter a family name and click **Create family**. You become the family admin. This happens only once.
3. Click **Family**, then add each family member's Google email under **Invited emails**. Include the Google account the WhatsApp assistant's browser signs in with.
4. Everyone else just opens the address and signs in with Google. They go straight to the list, with no other steps.
5. On a phone, add the page to the home screen:
   - **iPhone (Safari):** tap Share, then "Add to Home Screen".
   - **Android (Chrome):** open the menu, then "Add to Home screen" or "Install app".

---

## Works offline
Each phone keeps its own copy of the list, so the app opens instantly and you can add, tick,
delete and change categories with no connection (in the supermarket basement, for example).
Changes wait on the phone (marked ⏳) and sync by themselves as soon as there's internet.

When family members change the list at the same time:
- The same item added on two phones is merged into one.
- Ticking / unticking: the last change to reach the server wins.
- An item deleted by someone else stays deleted, even if you ticked it offline.

The logic is in [`src/lib/offline.ts`](src/lib/offline.ts) (tested in `api/_lib/offline.test.ts`).
Signing out removes the saved copy from the phone.

## Categories (supermarket sections + pharmacy)
Items are sorted automatically by name into supermarket sections (fruit & veg, bread, dairy, meat,
pantry, snacks, drinks, frozen, paper & cleaning, general) and **Pharmacy**. Anything unclear goes to
**General**. The chips at the top show everything, only the supermarket, or only the pharmacy.

- When adding, the category menu under the name shows the automatic guess; pick another one if you like.
- To move an item later, tap the emoji button on its row and choose a category.
- A choice is remembered for the whole family: the same item name goes there next time.

To save those choices, run [`supabase/migrations/0003_categories.sql`](supabase/migrations/0003_categories.sql)
once in Supabase **SQL Editor**. Without it, automatic sorting still works but choices aren't saved.
The keyword lists live in [`src/lib/categories.ts`](src/lib/categories.ts).

## WhatsApp bot (optional)

Family members send a WhatsApp message to the family bot number, for example `תוסיף 2 קוטג'`, `חלב, ביצים`, `רשימה`, `קניתי חלב` or `תמחק במבה` (English works too: `add milk`, `list`, `bought milk`). The bot matches the **sender's phone number** to a family member, updates the list (everyone sees it live in the app), and replies. People who only use WhatsApp don't need an app account.

The bot runs on Vercel at `/api/whatsapp` (code in [`api/`](api)) and uses Meta's **WhatsApp Cloud API**. Its own replies inside a conversation that a user started are free.

### 1. Database
In Supabase **SQL Editor**, run [`supabase/migrations/0002_whatsapp.sql`](supabase/migrations/0002_whatsapp.sql).

### 2. Meta / WhatsApp
1. Go to https://developers.facebook.com → **My Apps → Create app** → use case **Other** → type **Business**. Add the **WhatsApp** product.
2. In **WhatsApp → API Setup** you get a free **test number** and its **Phone number ID**. The test number can talk to up to 5 numbers you add under **To** (enough for the family). To use your own number later, add it on the same page. It must be a number that isn't already on WhatsApp.
3. **Permanent token:** in https://business.facebook.com → **Settings → Users → System users**, add a system user (Admin). Under **Assign assets**, give it the app with full control. Then **Generate token** for the app, with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`, expiry **Never**. (The token shown on API Setup expires after 24 hours.)
4. **App secret:** **App settings → Basic → App secret**.

### 3. Vercel environment variables
In the Vercel project: **Settings → Environment Variables**, then redeploy:

| Name | Value |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **secret** key (`sb_secret_…`) or legacy `service_role`. Server only, never in the app. |
| `WHATSAPP_TOKEN` | the permanent token from step 2.3 |
| `WHATSAPP_PHONE_NUMBER_ID` | from API Setup |
| `WHATSAPP_APP_SECRET` | from step 2.4 |
| `WHATSAPP_VERIFY_TOKEN` | any long random text you make up (used once in the next step) |
| `VITE_WHATSAPP_BOT_NUMBER` | optional: the bot's phone number, shows a "Message the bot" button in the app |

### 4. Connect the webhook
In Meta: **WhatsApp → Configuration → Webhook → Edit**:
- Callback URL: `https://shopping-list-family-ten.vercel.app/api/whatsapp`
- Verify token: the same `WHATSAPP_VERIFY_TOKEN`
- Click **Verify and save**, then under **Webhook fields** subscribe to **messages**.

### 5. Add the family's numbers
In the app: **Family → WhatsApp numbers**. The admin can add anyone's number and name; other members can add their own. Then each person sends "היי" to the bot.

## Signing in with an email code

Besides Google, people can sign in with a one-time code sent to their email (it must also be on the invite list to join the family). For the email to contain the code:

Supabase → **Authentication → Emails → Templates**. In both **Magic Link** and **Confirm signup**, add this line to the message body and save:

```
Your code: {{ .Token }}
```

Supabase's built-in email sender is limited to a few emails per hour, which is fine for a family.

## For a browser-based assistant

After signing in with Google, the page has:

- A text field labeled **Item** and an optional field labeled **Quantity (optional)**.
- A button labeled **Add**. A status line confirms "Added: X", or says "X is already on the list".
- A **To buy** list with one checkbox per item; the checkbox's label is the item name. Ticking it marks the item as bought.
- A **Delete** button on each item.
- In Hebrew mode the labels are פריט, כמות (לא חובה), הוספה, לקנות and מחיקה. The language button at the top switches between the two.

## Running locally (developers)

```bash
cp .env.example .env.local   # fill in the two values
npm install
npm run dev
```

## Schedule (לוז זלקין) and recipes

Two more shared sections, in the bottom tabs: 🗓️ **לוז** (family schedule) and 🍲 **מתכונים** (recipes).
Both work offline, like the shopping list, and sync to the whole family.

- **Schedule:** events with a date, a time or "all day", several days, who it's for, where, notes,
  and repeating every week / month / year (birthdays show the age). Filter by family member.
- **Recipes:** ingredients (one per line), preparation, time, servings, tags, link, and search.
  Pick ingredients and add them to the shopping list in one tap ("2 כוסות קמח" becomes קמח, 2 כוסות).

Needs a database update once: run `supabase/migrations/0004_calendar_recipes.sql` in the Supabase SQL Editor.

## Packages (חבילות)

📦 tab: what was ordered, from where, delivery company, tracking number (one tap opens tracking:
Israel Post numbers go to Israel Post, others to 17track), pickup point and pickup code (shown large),
expected date and status (ordered → on the way → waiting for pickup → collected). Works offline.

Needs a database update once: run `supabase/migrations/0005_packages.sql` (safe before or after 0004).

## Links for a helper bot (e.g. a WhatsApp agent that uses the site)

Each link opens the section with an empty form ready to fill; every field has a visible name.

| Link | Opens |
| --- | --- |
| `/` | Shopping list: field "פריט" (Item), button "הוספה" (Add) |
| `/#recipes/new` | New recipe: שם המתכון, מצרכים (one per line), אופן ההכנה, דקות, מנות, תגיות, קישור → שמירה |
| `/#calendar/new` | New event: מה, תאריך, משעה, עד שעה, כל היום, מי, חוזר, איפה, הערות → שמירה |
| `/#packages/new` | New package: מה הוזמן, מאיפה, חברת משלוחים, מספר מעקב, סטטוס, תאריך צפוי, נקודת איסוף, קוד איסוף → שמירה |
