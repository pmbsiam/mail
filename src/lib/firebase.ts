import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export async function signInWithSocializor(email: string, password: string) {
  // Domain emails are now first-class Firebase users. No Gmail mapping.
  const firebaseEmail = email.trim().toLowerCase();
  return signInWithEmailAndPassword(auth, firebaseEmail, password);
}
