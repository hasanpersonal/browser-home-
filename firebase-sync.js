// Firebase config is public web-app metadata. Access is protected by Firestore rules, not by this key.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyC_X7kI9zBBqRPbM3UKkB5ykz8y1c3QuW4',
  authDomain: 'homepage-imrul.firebaseapp.com',
  projectId: 'homepage-imrul',
  storageBucket: 'homepage-imrul.firebasestorage.app',
  messagingSenderId: '1072413707621',
  appId: '1:1072413707621:web:49d3a62212484a104d258c',
  measurementId: 'G-MH05RYKD1E'
});

let record;
let pending;
let writeTimer;
let writing = Promise.resolve();
const status = (message) => {
  const element = document.getElementById('sync-status');
  if (element) element.textContent = message;
};

window.dispatchEvent(new CustomEvent('nova-firebase-ready', { detail: {
  async connect() {
    const { user } = await signInAnonymously(getAuth(app));
    record = doc(getFirestore(app), 'users', user.uid);
    const snapshot = await getDoc(record);
    return snapshot.exists() ? snapshot.data() : null;
  },
  save(page) {
    // Serialize writes so a slow previous write cannot overwrite the latest state.
    pending = JSON.parse(JSON.stringify(page));
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      const next = pending;
      writing = writing.catch(() => {}).then(() => setDoc(record, { page: next, updatedAt: Date.now() }))
        .then(() => status('Firebase synced · Anonymous account on this device'))
        .catch(() => status('Saved locally · Firebase sync failed; export a backup'));
    }, 700);
  }
} }));
