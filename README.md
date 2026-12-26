# Expense Tracker Pro

A browser-based personal expense management application built with HTML, CSS, vanilla JavaScript, and Firebase Authentication/Cloud Firestore.

## Features

- Expense and transaction management
- Dashboard summaries and spending analytics
- Budgets, financial health insights, and spending heatmap
- Recurring expenses
- Loan and debt tracking
- Savings challenges
- Receipt scanning with OCR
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

## Data model

| Path | Contents |
| --- | --- |
| `users/{uid}` | Settings (budget, currency, theme), `schemaVersion: 2` |
| `users/{uid}/expenses/{id}` | One expense |
| `users/{uid}/recurringExpenses/{id}` | One recurring payment |
| `users/{uid}/loans/{id}` | One loan and its payments |
| `users/{uid}/challenges/{id}` | One savings challenge |
| `users/{uid}/backups/before-subcollections` | Copy of the old single-document data |

Older accounts are moved to this layout the first time they sign in. If a first attempt was interrupted, a second copy named `before-subcollections-retry` may exist. The backups are not updated afterwards; delete it in the Firebase console once you are satisfied.

Loading reads one document per record, which counts towards Firestore's read quota.

## Development notes

The HTML entry points remain in the repository root to preserve the existing Firebase Hosting routes. Styles and JavaScript modules are grouped under `assets/` for easier navigation and maintenance.
