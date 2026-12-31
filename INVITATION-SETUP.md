# One-time invitation setup

This project uses one-time invitation tokens to gate creation of new Firestore user profiles.

## What this changes

- Existing users retain their current `users/{uid}` documents and data.
- New users must provide a valid, unused invitation token.
- The raw token is never stored in Firestore or in the application source.
- Firestore stores only the token's SHA-256 hash as the invitation document ID.
- Claiming an invitation and creating the user profile happen in one atomic Firestore batch.
- Firebase Authentication may still create an account before the Firestore batch is accepted. The app attempts to delete that Auth account if the claim fails. This gates application data; it does not fully prevent Firebase Auth account creation without a trusted backend.

## Create an invitation

1. Open `tools/invitation-generator.html` locally in a modern browser (or use the hosted copy).
2. Click **Generate invitation**.
3. Copy both the invitation token and its SHA-256 document ID. Send the token privately to one intended user. Keep it safe; it cannot be recovered from Firestore.
4. In Firebase Console, open project `expensetracker-ehti` → Firestore Database → Data.
5. Create a collection named `invitations`.
6. Create a document whose document ID is the generated SHA-256 hash.
7. Add one field: `status` (type **string**) with value `available`.
8. Recommended: add `expiresAt` (type **timestamp**), for example 7 days from now. After that time the token no longer works. Without it the token stays open until used.
9. Save. Do not store the raw invitation token in the document.

After registration, the app atomically changes `status` to `claimed`, adds `claimedBy` and `claimedAt`, and creates `users/{uid}`. A claimed invitation cannot be reused.

## Deploy Firestore rules safely

The repository includes `firestore.rules`, and `firebase.json` now points Firebase CLI to it.

1. Confirm Firebase CLI is logged into the account that owns `expensetracker-ehti`.
2. Run `firebase use expensetracker-ehti` or verify the selected project.
3. Back up the currently deployed rules.
4. Deploy with `firebase deploy --only firestore:rules --project expensetracker-ehti`.
5. Test an existing account's login, profile read, and expense save before inviting anyone.

Do not delete or recreate existing `users/{uid}` documents. The rules preserve access to existing user documents while requiring a one-time claim for new profile creation.
