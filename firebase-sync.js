// Public Firebase web configuration. This homepage uses one shared Firestore document.
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyC_X7kI9zBBqRPbM3UKkB5ykz8y1c3QuW4',
  authDomain: 'homepage-imrul.firebaseapp.com',
  projectId: 'homepage-imrul',
  storageBucket: 'homepage-imrul.firebasestorage.app',
  messagingSenderId: '1072413707621',
  appId: '1:1072413707621:web:49d3a62212484a104d258c',
  measurementId: 'G-MH05RYKD1E'
});

// Every installation points to exactly the same document, without an account or device ID.
const record = doc(getFirestore(app), 'pages', 'homepage');
const DIRTY_KEY = 'nova-shared-unsynced';
let ready = false;
let pending = null;
let timer;
let writing = Promise.resolve();
let report = () => {};

function writeLatest() {
  if (!ready || !pending) return;
  clearTimeout(timer);
  const next = pending;
  pending = null;
  writing = writing.catch(() => {}).then(() => setDoc(record, { page: next, updatedAt: Date.now() }))
    .then(() => {
      if (pending) {
        writeLatest();
      } else {
        localStorage.removeItem(DIRTY_KEY);
        report('Synced across devices');
      }
    })
    .catch((error) => {
      pending = pending || next;
      if (error.code === 'permission-denied') {
        report('Cloud access denied · Publish the Firestore rules in README');
      } else {
        report('Saved on this device · Cloud write failed; retrying');
        timer = setTimeout(writeLatest, 5000);
      }
    });
}

window.addEventListener('online', () => {
  if (pending && ready) {
    clearTimeout(timer);
    timer = setTimeout(writeLatest, 250);
  }
});

const bridge = {
  start({ getLocal, onRemote, onStatus }) {
    report = onStatus;
    report('Connecting to Firebase…');
    onSnapshot(record, { includeMetadataChanges: true }, (snapshot) => {
      if (snapshot.metadata.fromCache) {
        report('Offline · Changes saved on this device until connected');
        return;
      }
      if (snapshot.metadata.hasPendingWrites) return;
      const remote = snapshot.exists() ? snapshot.data().page : null;
      if (!ready) {
        ready = true;
        if (localStorage.getItem(DIRTY_KEY) === '1' || !remote) {
          pending = getLocal();
          report('Uploading your homepage…');
          writeLatest();
        } else {
          onRemote(remote);
          report('Synced across devices');
        }
        return;
      }
      if (pending || localStorage.getItem(DIRTY_KEY) === '1') return;
      if (remote) onRemote(remote);
      report('Synced across devices');
    }, (error) => {
      console.warn('Nova Firebase sync:', error.code || error.message);
      report(error.code === 'permission-denied'
        ? 'Cloud access denied · Publish the Firestore rules in README'
        : 'Firebase unavailable · Saved on this device only');
    });
  },
  save(page) {
    pending = JSON.parse(JSON.stringify(page));
    localStorage.setItem(DIRTY_KEY, '1');
    report(ready ? 'Saving to all devices…' : 'Saved locally · Waiting for Firebase');
    if (ready) {
      clearTimeout(timer);
      timer = setTimeout(writeLatest, 400);
    }
  }
};

window.dispatchEvent(new CustomEvent('nova-firebase-ready', { detail: bridge }));
