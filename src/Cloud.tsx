import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  deleteDoc,
  runTransaction,
} from "firebase/firestore/lite";
import { useState, useEffect, type ReactNode } from "react";
import { Discovery } from "./Discovery";
const config = import.meta.env.VITE_FIREBASE_CONFIG;
const app = config ? initializeApp(JSON.parse(config)) : null;
const auth = app ? getAuth(app) : null;
export function Cloud({ children }: { children: ReactNode }) {
  const [user, set] = useState<User | null>(null),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (auth) return onAuthStateChanged(auth, set);
  }, []);
  if (!auth)
    return import.meta.env.VITE_HOSTED === "true" ? (
      <p>Firebase configuration required.</p>
    ) : (
      children
    );
  if (!user)
    return (
      <>
        <section className="access">
          <h2>Find your public profiles</h2>
          <p>Sign in to search by name or username. No file upload needed.</p>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              wait(true);
              warn("");
              try {
                await signInWithPopup(auth, new GoogleAuthProvider());
              } catch (e) {
                const code = (e as { code?: string }).code;
                warn(
                  code === "auth/popup-closed-by-user"
                    ? "Sign-in cancelled."
                    : code === "auth/unauthorized-domain"
                      ? "This site needs to be added to Firebase authorized domains."
                      : code === "auth/operation-not-allowed"
                        ? "Enable Google in Firebase Authentication."
                        : "Sign-in unavailable. Allow pop-ups and try again.",
                );
              } finally {
                wait(false);
              }
            }}
          >
            Continue with Google
          </button>
          <div role="status">{error}</div>
        </section>
        {import.meta.env.VITE_HOSTED !== "true" && children}
      </>
    );
  async function request(path: string, data: any) {
    if (!user || !app || auth?.currentUser?.uid !== user.uid) throw Error();
    const db = getFirestore(app),
      ref = doc(db, "searchHistory", user.uid);
    if (path === "search-history") {
      if (data.clear) {
        await deleteDoc(ref);
        return { history: [] };
      }
      return { history: (await getDoc(ref)).data()?.history ?? [] };
    }
    if (path !== "discover") throw Error();
    const res = await fetch("/api/cloud", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (await user.getIdToken()),
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw Error();
    const entry = await res.json();
    if (
      data.save &&
      entry.result.some((r: { status: string }) => r.status !== "unavailable")
    ) {
      try {
        await runTransaction(db, async (tx) => {
          const old = (await tx.get(ref)).data()?.history ?? [];
          tx.set(ref, { history: [entry, ...old].slice(0, 10) });
        });
      } catch {
        entry.saveFailed = true;
      }
    }
    return entry;
  }
  return (
    <section className="access">
      <div className="line">
        <strong>Signed in with Google</strong>
        <button onClick={() => void signOut(auth)}>Sign out</button>
      </div>
      <Discovery key={user.uid} account={user.uid} request={request} cloud />
    </section>
  );
}
