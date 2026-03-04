// ╔═══════════════════════════════════════════════════════╗
// ║          NOWMONEY — FIREBASE CONFIGURATION            ║
// ║  Reemplaza los valores de abajo con tu configuración  ║
// ║  de Firebase: https://console.firebase.google.com    ║
// ╚═══════════════════════════════════════════════════════╝

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, query, where, orderBy, limit, getDocs, addDoc, onSnapshot, Timestamp
}
  from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getMessaging, getToken, onMessage }
  from "https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging.js";

// ─── FILL THESE IN ─────────────────────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyD_xsIENU0pBztecMze4oYWDmIzjGhzgeg",
  authDomain: "nowmoney-dc1a4.firebaseapp.com",
  projectId: "nowmoney-dc1a4",
  storageBucket: "nowmoney-dc1a4.firebasestorage.app",
  messagingSenderId: "513859988994",
  appId: "1:513859988994:web:7f1511e832066c4c4e811b"
};
// ────────────────────────────────────────────────────────

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const messaging = getMessaging(app);
const googleProvider = new GoogleAuthProvider();

export {
  auth, db, messaging, googleProvider,
  GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, query, where, orderBy, limit, getDocs, addDoc, onSnapshot, Timestamp,
  getToken, onMessage
};
