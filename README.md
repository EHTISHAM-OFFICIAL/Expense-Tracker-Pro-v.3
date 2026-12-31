# Expense Tracker Pro

A browser-based personal expense management application built with HTML, CSS, vanilla JavaScript, and Firebase Authentication/Cloud Firestore.

## Features

- Expense and transaction management
- Dashboard summaries and spending analytics
- Budgets, financial health insights, and spending heatmap
- Recurring expenses
- Loan and debt tracking
- Income tracking and savings goals (add, withdraw, move between goals, regular contributions)
- Made for students too: pocket money, Eidi, scholarship, stipend and tutoring as income sources, weekly or monthly regular income, and an "I am a" choice that puts your usual sources and goal ideas first
- One-tap quick saving with undo, goal templates, monthly saving streak and badges
- History for any year, all time or custom dates
- Settings for balance, financial year, targets, backup (with an optional password), restore and resets
- Monthly recap and year in review as a picture you can save or share
- Savings challenges
- Quick add: a floating + button that records a usual purchase in two taps, with undo
- Reminders on the dashboard for loans, recurring payments, savings plans and streaks
- "Will my money last?": what is safe to spend a day until the next income, after bills, dues and planned savings
- Split a bill: your share becomes an expense and friends' shares become loans
- Semester planner with a linked savings goal
- A short first-time setup, and dashboard and Savings cards you can hide or reorder
- Monthly recap with a picture you can save or share, with amounts hidden if you like
- Installable on phones and desktops; with "Keep me signed in" it opens without a connection and syncs your changes later
- Optional PIN lock for this device
- Urdu, right to left (menus, buttons, headings and forms; many longer sentences are still English)
- Receipt scanning: a guided camera that warns about light, glare, blur and framing, reads the receipt on your device (needs internet the first time) and lets you check the shop, total, date and items before saving
- Data import and export
- Currency and theme preferences
- Firebase-backed accounts and cloud data synchronization

## Project structure

```text
.
├── assets/
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── app/       # Dashboard, expenses, analytics, loans, scanner, and UI logic
│       ├── auth/      # Authentication state and session management
│       └── firebase/  # Firebase setup and cloud synchronization
├── index.html
├── login.html
├── favicon.ico
├── firebase.json
├── .firebaserc
└── README.md
```

## Technology

- HTML5, CSS3, and vanilla JavaScript
- Firebase Authentication and Cloud Firestore
- Chart.js, SheetJS, and Tesseract.js
- Font Awesome

## Run locally

Serve the project through a local HTTP server because the application uses browser ES modules and Firebase services. From the project root, run:

```bash
npx serve .
```

Then open the local URL provided by the server. Configure the Firebase project for your environment before using authentication or cloud storage.

## Deploying

With the Firebase CLI installed and access to the configured project, deploy the rules and the site together from the project root:

```bash
firebase deploy --only firestore:rules,hosting
```

`tools/`, the rules file and Markdown files are not published.

## Installable app

`manifest.webmanifest` and `sw.js` make the site installable. The service worker stores app files and public libraries only, never account data, and always tries the network first for the app's own files. Add any new script or stylesheet to the `SHELL` list in `sw.js` (a test checks this).

## Security

The Firebase configuration in the browser is public by design. Access is enforced by `firestore.rules`, not by the page code.

### Invitation-only registration

1. An administrator opens `tools/invitation-generator.html` locally. It creates a random token and its SHA-256 hash.
2. The administrator creates `invitations/{hash}` in the Firebase console with `status: "available"`, and gives the raw token to one person. The raw token is never stored.
3. On registration the app hashes the token, creates the Auth account, then in one atomic batch marks the invitation `claimed` and creates `users/{uid}`.
4. The rules allow that profile to be created only if the same batch moves that invitation from `available` to `claimed` for the same user. Invitations cannot be listed, created or deleted by clients, and can be claimed once.

Firebase Authentication itself still lets anyone create a bare account with the public configuration. Such an account has no profile, so the rules give it no access to subcollections and the app signs it out.

### Access to data

- A user can reach only their own `users/{uid}` document.
- Subcollections additionally require that the profile exists, meaning the user was invited.
- The administrator account ID in the rules is the only one that can access `admin/`.

### Data on the device

The browser keeps a working copy of the signed-in user's data. It is removed on logout, and when the login page finds no kept sign-in. If the last changes cannot be uploaded at logout, the app warns and offers a backup download first.

One exception: changes the cloud has not yet confirmed are also stored on the device, per account (`etp_outbox_<uid>`). They survive a closed tab or an expired sign-in and are uploaded the next time that account signs in. A completed upload, or choosing "Log out and erase", removes them.

With "Keep me signed in", the last confirmed data is also kept in IndexedDB (`etp-offline`) so the app can open offline. It is removed on logout and can be turned off in Settings. Nothing is written to the cloud from this copy: on reconnect the app reloads and merges the waiting changes.

The PIN lock stores only a salted PBKDF2 hash. It hides the app from someone holding the device; it does not encrypt anything on it. A forgotten PIN signs the account out.

## Data model

| Path | Contents |
| --- | --- |
| `users/{uid}` | Settings (budget, currency, theme, `finance` map), `schemaVersion: 2` |
| `users/{uid}/incomes/{id}` | One income record |
| `users/{uid}/savingsGoals/{id}` | One savings goal |
| `users/{uid}/savingsTransactions/{id}` | One deposit, already-saved amount, withdrawal or transfer |
| `users/{uid}/expenses/{id}` | One expense |
| `users/{uid}/recurringExpenses/{id}` | One recurring payment |
| `users/{uid}/loans/{id}` | One loan and its payments |
| `users/{uid}/challenges/{id}` | One savings challenge |
| `users/{uid}/backups/before-subcollections` | Copy of the old single-document data |

Older accounts are moved to this layout the first time they sign in. If a first attempt was interrupted, a second copy named `before-subcollections-retry` may exist. The backups are not updated afterwards; delete it in the Firebase console once you are satisfied.

Loading reads one document per record, which counts towards Firestore's read quota.

No migration is needed for the new collections and `finance` map: they start empty. They do need the newer `firestore.rules`. With the old rules the app still loads and saves expenses, and switches income and savings off with a message.

## How money is calculated

All calculations are in `assets/js/app/app-finance.js`, in whole cents.

| Figure | Formula (records up to today) |
| --- | --- |
| Available balance | starting balance + income − expenses − moved into savings + taken out of savings + loan money in − loan money out |
| Total savings | deposits + already-saved amounts − withdrawals |
| Net position | available + total savings + money owed to you − money you owe |
| Savings rate | (deposits − withdrawals) ÷ income for the period |

- Saving is not an expense and withdrawing is not income. Transfers between goals change no total.
- "Already saved" amounts add to savings without taking from the balance.
- The available balance counts only records dated on or after the starting date, and is not shown until one is set.
- Money owed you repay is already recorded as an expense, so it is not subtracted twice. Counting loans in the balance can be switched off.

## Years

Nothing is reset or deleted when a year starts. "This year" totals are worked out from each record's date (the device's local date), using the start month chosen in Settings (January by default). Earlier years stay under History. The monthly budget and monthly savings target carry over; yearly targets belong to one year.

## Backup, restore and reset

- A JSON backup (version 3) holds expenses, income, savings, loans, recurring payments, challenges, budget, currency and money settings. CSV, Excel and text exports hold expenses only.
- **Download with password** locks the file with AES-256-GCM, using a key made from the password with PBKDF2-SHA256 (600,000 rounds). The password is not stored, so it cannot be recovered. Other downloads, including the automatic one before a reset or replace, are not locked.
- Restore can merge (no duplicates) or replace. Parts missing from an older backup are left as they are.
- A reset needs a connection, uploads pending changes, downloads a backup and asks for a typed phrase.
  - A past year: that year's records are removed; balances today stay the same.
  - The current year: balances return to what they were when the year began.
  - Everything: all financial data is removed; the account and preferences stay.

## Tests

```bash
npm ci
npm test              # money calculations and app files
npm run test:browser  # the app in a real browser, with an in-memory stand-in for Firebase
npm run test:rules    # firestore.rules against the Firebase emulator (needs Java)
```

The first two never touch your Firebase project. All three run on GitHub for every push to `main`. `package.json` exists only for these tests; the site has no build step.

## Development notes

The HTML entry points remain in the repository root to preserve the existing Firebase Hosting routes. Styles and JavaScript modules are grouped under `assets/` for easier navigation and maintenance.
