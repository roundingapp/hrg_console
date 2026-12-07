// Firebase for the read-only console: Google project hrg-clinical (HIPAA agreement signed). Moved from
// hrg-pay-tracker on 2026-12-07: same e-mail and password as before.
// Memory cache only — no PHI is persisted in the browser (no IndexedDB/offline cache).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeFirestore, doc, getDocFromServer, onSnapshot, collection, addDoc, serverTimestamp, query, where, getDocsFromServer, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
const app = initializeApp({
  apiKey: "AIzaSyCtZThj3-cRkFbyekUJ1bRawphWxrt6pdg",
  authDomain: "hrg-clinical.firebaseapp.com",
  projectId: "hrg-clinical",
  storageBucket: "hrg-clinical.firebasestorage.app",
  messagingSenderId: "835807479570",
  appId: "1:835807479570:web:49635da47b784f50eed5cb",
});
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
window._fb = { db, auth: getAuth(app), fns: { doc, getDocFromServer, onSnapshot, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  collection, addDoc, serverTimestamp, query, where, getDocsFromServer, Timestamp } };
window.dispatchEvent(new Event("firebase-ready"));
