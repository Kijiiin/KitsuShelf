import { initializeApp } from './firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from './firebase-auth.js';

export function createSession(config) {
  const auth = getAuth(initializeApp(config));
  auth.languageCode = 'it';
  const provider = new GoogleAuthProvider();
  return {
    ready:auth.authStateReady(),
    token:() => auth.currentUser?.getIdToken(),
    signIn:() => signInWithPopup(auth,provider),
    signOut:() => signOut(auth)
  };
}
