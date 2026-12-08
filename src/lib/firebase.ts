import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithEmailAndPassword } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

// Estas variables VITE_* son la configuración PÚBLICA de la app web de Firebase.
// Nunca pongas aquí claves privadas de proveedores de IA ni de pagos.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);
const app = firebaseConfigured ? initializeApp(config) : null;

// App Check es opcional: se activa solo si hay clave pública de reCAPTCHA v3 configurada.
const appCheckKey = import.meta.env.VITE_APPCHECK_SITE_KEY as string | undefined;
if (app && appCheckKey) initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckKey), isTokenAutoRefreshEnabled: true });

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app && config.storageBucket ? getStorage(app) : null;
export const googleProvider = new GoogleAuthProvider();

// Solo en desarrollo (npm run dev) y si VITE_USE_EMULATORS=true: usa los emuladores locales de Firebase
// (firebase emulators:start) en lugar del proyecto real. El servidor local se inicia con npm run dev:api. Nunca se activa en la versión publicada.
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === "true" && auth && db) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  // Atajo para pruebas locales: iniciar sesión con correo y contraseña de una cuenta del emulador.
  (window as unknown as { monTestSignIn: (e: string, p: string) => Promise<unknown> }).monTestSignIn = (e, p) => signInWithEmailAndPassword(auth!, e, p);
}
