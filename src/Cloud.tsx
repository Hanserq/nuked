import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  deleteDoc,
  runTransaction,
} from "firebase/firestore/lite";
import { useState, useEffect, type ReactNode } from "react";
import { Discovery } from "./Discovery";
import { SignIn } from "./SignIn";
const config = import.meta.env.VITE_FIREBASE_CONFIG;
// Opt-in until Google accepts this origin as a redirect URI. Keep popup login on the original helper.
const redirect =
  location.origin === "https://nuked-sepia.vercel.app" &&
  new URLSearchParams(location.search).get("signin") === "redirect";
const app = config
  ? initializeApp({
      ...JSON.parse(config),
      ...(redirect ? { authDomain: location.hostname } : {}),
    })
  : null;
const auth = app ? getAuth(app) : null;
export function Cloud({ children }: { children: ReactNode }) {
  const [user, set] = useState<User | null>(null);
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
        <SignIn auth={auth} redirect={redirect} />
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
    const run = async (refresh = false) =>
      fetch("/api/cloud", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (await user.getIdToken(refresh)),
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      });
    let res = await run();
    if (res.status === 401 && auth.currentUser?.uid === user.uid)
      res = await run(true);
    if (!res.ok) {
      const field =
        res.status === 400
          ? (await res.json().catch(() => ({}))).field
          : undefined;
      throw Object.assign(new Error("Search unavailable"), {
        status: res.status,
        field,
      });
    }
    const entry = await res.json();
    if (data.save) {
      if (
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
      } else {
        entry.saveSkipped = true;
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
