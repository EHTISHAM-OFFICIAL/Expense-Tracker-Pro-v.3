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

## Firebase Hosting

With the Firebase CLI installed and access to the configured Firebase project, deploy from the project root:

```bash
firebase deploy --only hosting
```

## Security

Firebase client configuration is visible in the browser by design. Firestore access must be protected with appropriate Firestore Security Rules. Invitation-only registration must be enforced by a trusted server-side mechanism; a code embedded in client-side JavaScript is inspectable and is not a secure secret.

## Development notes

The HTML entry points remain in the repository root to preserve the existing Firebase Hosting routes. Styles and JavaScript modules are grouped under `assets/` for easier navigation and maintenance.
