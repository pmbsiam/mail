import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export async function signInWithSocializor(email: string, password: string) {
  // Map name@socializor.xyz -> name@gmail.com for Firebase
  let firebaseEmail = email.trim().toLowerCase();
  if (firebaseEmail.endsWith('@socializor.xyz')) {
    const local = firebaseEmail.split('@')[0];
    firebaseEmail = `${local}@gmail.com`;
  }
  return signInWithEmailAndPassword(auth, firebaseEmail, password);
}
