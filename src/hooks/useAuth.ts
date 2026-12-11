import { useEffect, useState } from "react";
import { GoogleAuthProvider, linkWithPopup, onAuthStateChanged, signInAnonymously, signInWithCredential, signInWithPopup, signOut, type User } from "firebase/auth";
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, googleProvider } from "../lib/firebase";
import type { UserProfile } from "../lib/types";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState(!auth);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, async u => {
      setUser(u); setReady(true);
      if (!u) { setProfile(null); setIsAdmin(false); return; }
      const token = await u.getIdTokenResult();
      setIsAdmin(token.claims.admin === true);
      if (db) {
        const ref = doc(db, "users", u.uid);
        const snap = await getDoc(ref).catch(() => null);
        if (snap && !snap.exists() && !u.isAnonymous) {
          // El plan NUNCA se envía desde el navegador: las reglas lo prohíben.
          await setDoc(ref, { displayName: u.displayName ?? "", photoURL: u.photoURL ?? "", email: u.email ?? "", createdAt: serverTimestamp() }).catch(() => undefined);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    return onSnapshot(doc(db, "users", user.uid), s => setProfile((s.data() as UserProfile) ?? null), () => setProfile(null));
  }, [user]);

  return {
    user, profile, isAdmin, ready,
    login: async () => {
      if (!auth) throw new Error("Firebase aún no está configurado. Revisa el archivo .env.");
      const cur = auth.currentUser;
      if (cur?.isAnonymous) {
        // Invitado → cuenta de Google: se conserva lo que escribió sin cuenta.
        try { await linkWithPopup(cur, googleProvider); await cur.reload(); setUser(auth.currentUser); return; }
        catch (e) {
          const cred = GoogleAuthProvider.credentialFromError(e as never);
          if (cred) { await signInWithCredential(auth, cred); return; } // la cuenta de Google ya existía
          throw e;
        }
      }
      await signInWithPopup(auth, googleProvider);
    },
    /** Sin cuenta: crea una sesión anónima para poder chatear (10 mensajes). */
    ensureUser: async () => {
      if (!auth) throw new Error("Firebase aún no está configurado.");
      if (!auth.currentUser) await signInAnonymously(auth);
    },
    logout: async () => { if (auth) await signOut(auth); }
  };
}

const PLAN_RANK = ["free", "pro", "coding", "max"];
export function planActive(p: UserProfile | null): UserProfile["plan"] {
  const now = Date.now();
  const paid = p?.plan && p.plan !== "free" && (p.planExpiresAt?.toMillis?.() ?? 0) > now ? p.plan : "free";
  // Compensación del soporte (tiempo de un plan); manda si es mejor que el plan pagado.
  const comp = p?.compPlan && p.compPlan !== "free" && (p.compExpiresAt?.toMillis?.() ?? 0) > now ? p.compPlan : "free";
  return PLAN_RANK.indexOf(comp) > PLAN_RANK.indexOf(paid) ? comp : paid;
}
