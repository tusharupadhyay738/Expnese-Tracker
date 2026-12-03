# Expense Tracker

Track income and expenses with an email and password account. Firebase Authentication handles sign-up and login. Cloud Firestore saves your transactions and updates the dashboard in real time.

## Run the app

1. Extract the ZIP to a folder and open a terminal in that folder. You need Node.js and an internet connection.
2. Run `node prepare-hosting.cjs --serve`.
3. Open [http://127.0.0.1:8080](http://127.0.0.1:8080) in your browser.
4. Enter your email and a password and click **Sign Up**. If you already have an account, click **Log In**.
5. Add an income or expense to check that the dashboard updates. Log out and log back in to see your saved transactions.

The app already points to the project's Firebase backend. Each person should create their own account. Stop the local server by pressing Ctrl+C.

## Set up a separate Firebase backend

1. In the [Firebase Console](https://console.firebase.google.com/), create a project and register a web app using the **Web** icon. Replace the `firebaseConfig` object in `firebase-config.js` with your web app's config.
2. Open **Authentication → Sign-in method**, enable **Email/Password**, and save.
3. Open **Firestore Database** and create the default Standard edition database in **Production mode**. Publish the contents of `firestore.rules` in the **Rules** tab. The rules restrict each user's transaction records to that user's account.

## Publish a browser link

With the Firebase CLI installed, sign in as a user with permission to deploy Hosting for the project. Prepare the site files and deploy to the project ID in `firebase-config.js`.

```sh
node prepare-hosting.cjs
firebase login
firebase deploy --only hosting --project YOUR_PROJECT_ID
```

The CLI prints the Hosting URL. If Hosting is new for your project, open **Hosting** in the Firebase Console and complete its setup before deploying.

## How it works

- `index.html` and `style.css` define the login form and dashboard.
- `auth.js` signs users up and in, signs them out, and switches screens when their session changes.
- `app.js` adds, displays, and deletes transactions under `users/{uid}/transactions/{transactionId}`. A Firestore listener refreshes the dashboard as records change.
- `ai-service.js` provides quick entry, insights, and a local financial advisor. The optional Gemini integration uses a separately supplied API key.
