# Budget Buddy — Deployment Guide (GitHub + Firebase + Vercel)

This guide walks you step by step from zero to a live **Budget Buddy** web app with **Google Sign-In**, **Email & Password**, **Guest Mode**, **Cloud Firestore sync**, and **native re-authentication account deletion** (Option A).

---

## Step 1: Create a GitHub Repository & Push Your Code

1. Go to [github.com/new](https://github.com/new) and sign in (or create a free account).
2. Name your repository `budget-buddy`.
3. Set visibility to **Private** (recommended while developing) or **Public**.
4. **Do NOT** check "Add a README", `.gitignore`, or license — click **Create repository**.
5. Open PowerShell inside this folder (`c:\Users\gtall\Documents\GOOGLE ANTIGRAVITY\Budgetting App`) and run:

```powershell
git init
git add .
git commit -m "Initial commit: Budget Buddy V1 ready for deployment"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/budget-buddy.git
git push -u origin main
```

*(Replace `YOUR-USERNAME` with your GitHub username. The included `.gitignore` ensures `node_modules/`, `.next/`, and `.env.local` are never uploaded.)*

---

## Step 2: Create & Configure Your Firebase Project (Free Spark Tier)

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Create a project**.
2. Name it `budget-buddy` (disable Google Analytics if you don't need it yet) → **Create project**.

### 2A. Enable Authentication Providers
1. In the left sidebar, go to **Build → Authentication → Get started**.
2. Under **Sign-in method**, enable these 3 providers:
   - **Email/Password** → Enable → Save
   - **Google** → Enable → choose your project support email → Save
   - **Anonymous** → Enable → Save *(lets Guest users try the app and seamlessly upgrade to Google or Email without losing any data)*

### 2B. Create Cloud Firestore Database
1. Go to **Build → Firestore Database → Create database**.
2. Choose **Start in production mode**.
3. Pick **`us-central1`** or **`us-east1`** (closest low-latency regions to Honduras) → **Enable**.

### 2C. Deploy Security Rules & Indexes
1. Open the **Rules** tab inside Firestore Database.
2. Copy the entire contents of `firestore.rules` from this project, paste it into the Firebase editor, and click **Publish**.
3. *(Optional, faster via CLI)* If you install Firebase CLI (`npm install -g firebase-tools`), you can deploy both rules and indexes anytime with:
   ```powershell
   firebase login
   firebase init firestore
   firebase deploy --only firestore:rules,firestore:indexes
   ```

### 2D. Copy Your 6 Web App Keys
1. Click the gear icon (**Project settings**) → **General**.
2. Scroll to **Your apps** → click the web icon **`</>`** → nickname `budget-buddy-web` → **Register app** (skip Firebase Hosting).
3. Copy the 6 values from `firebaseConfig`:
   - `apiKey` → `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `authDomain` → `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `projectId` → `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `storageBucket` → `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `messagingSenderId` → `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `appId` → `NEXT_PUBLIC_FIREBASE_APP_ID`

*(To test cloud sync locally first, copy `.env.example` to `.env.local`, paste those 6 values, and restart `npm run dev`.)*

---

## Step 3: Deploy on Vercel (Free Hobby Tier)

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with your GitHub account.
2. Import your **`budget-buddy`** repository.
3. Expand **Environment Variables** and add all 6 `NEXT_PUBLIC_FIREBASE_*` keys from Step 2D.
4. Click **Deploy**. In ~1 minute, Vercel will give you a live HTTPS URL like:
   `https://budget-buddy-xyz.vercel.app`

### Crucial Post-Deploy Step: Authorize Your Domain in Firebase
1. Return to **Firebase Console → Authentication → Settings → Authorized domains**.
2. Click **Add domain** and paste your Vercel domain (e.g. `budget-buddy-xyz.vercel.app`, without `https://`).
   - *Without this step, Google Sign-In will fail with `auth/unauthorized-domain`.*
3. *(If publishing Google OAuth publicly later)* In [Google Cloud Console → APIs & Services → OAuth consent screen](https://console.cloud.google.com/apis/credentials/consent), set your Privacy Policy URL to `https://YOUR-DOMAIN/privacy` and Terms URL to `https://YOUR-DOMAIN/terms` — both bilingual pages are already built in!

---

## Step 4: Quick Security Upgrade (Recommended Before Public Launch)
- Enable **Firebase App Check** (reCAPTCHA v3) in Firebase Console and set `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` in Vercel to block automated bots/spam against your Firestore quota.
- Set a **Budget Alert** in Google Cloud Console (e.g. `$5/month`) just in case traffic spikes.

---

## Step 5: Post-Deploy Verification Checklist
- [ ] Open your live `.vercel.app` URL on both desktop and phone.
- [ ] Verify `/privacy` and `/terms` load cleanly while logged out.
- [ ] Switch `EN | ES` on the Welcome screen and inside the app.
- [ ] Sign up with **Email & Password**, add a budget & transaction, refresh — data persists from Firestore.
- [ ] Open in an incognito window and sign in with **Google** — verify dashboard loads cleanly.
- [ ] Start as **Guest**, add a transaction, go to **Profile → Save My Data**, upgrade to Google or Email — verify the transaction is preserved.
- [ ] Test **Delete Account** with native re-auth (Google pop-up or password) — verify account & Firestore docs are permanently removed.
