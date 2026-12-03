

const firebaseConfig = {
  apiKey: "AIzaSyBTiOdIm5rcvFCzsm9Sy_wUOxsHyO-xkNk",
  authDomain: "expensetracker-14a41.firebaseapp.com",
  projectId: "expensetracker-14a41",
  storageBucket: "expensetracker-14a41.firebasestorage.app",
  messagingSenderId: "602849144873",
  appId: "1:602849144873:web:7148e359a822a3d2fc6c38",
  measurementId: "G-3H8X71J4EL"
};

// Initialize Firebase
let auth;
let db;

try {
  firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  db = firebase.firestore();
} catch (error) {
  console.error("Unable to initialize Firebase", error);
}
