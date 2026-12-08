// The game on its own site (Firebase Hosting), where it can reach a store of its own: this runs before the game
// itself and puts the visitor's account where the game looks for it (`mwOnline`). Every browser gets a nameless
// identity from Firebase (no sign-up, nothing to type); who the visitor is as a player comes from their invite code.
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { Account } from '../net/account';
import { rtdbTree } from './rtdb';

/** The site's Firebase project, from `firebase.config.json` when the site is built. None of it is secret. */
declare const MW_FIREBASE: { apiKey: string; authDomain: string; databaseURL: string; projectId: string; appId: string; [key: string]: string };

try {
  const app = initializeApp(MW_FIREBASE);
  const auth = getAuth(app);
  const uid = new Promise<string>((found, failed) => {
    let asked = false;
    onAuthStateChanged(auth, (user) => {
      if (user) return found(user.uid);
      // Nobody yet in this browser: ask for an identity, once.
      if (!asked) { asked = true; signInAnonymously(auth).catch(failed); }
    }, failed);
  });
  (globalThis as { mwOnline?: Account }).mwOnline = new Account(rtdbTree(getDatabase(app)), uid);
} catch (e) {
  // Without the store the game is still the game, for one screen.
  console.warn('Online play is not available:', e);
}
