# Family Shopping List · רשימת קניות משפחתית

A shared family shopping list that works as a web app and can be installed on a phone's home screen (PWA). It supports Hebrew and English.

- Sign in with Google (login only: name and email, no Gmail or Drive access).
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
