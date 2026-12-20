import { useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  type Auth,
} from "firebase/auth";

const messages: Record<string, string> = {
  "auth/popup-closed-by-user":
    "The Google window closed before Nuked received sign-in confirmation. You can try again.",
  "auth/popup-blocked":
    "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
  "auth/network-request-failed":
    "Nuked lost contact with Firebase. Check your connection and try again.",
  "auth/web-storage-unsupported":
    "Sign-in needs browser storage. Try a regular browser window.",
  "auth/unauthorized-domain":
    "This website isn’t on Firebase’s authorized domain list.",
  "auth/operation-not-allowed": "Google sign-in is disabled for this project.",
  "auth/too-many-requests":
    "Google sign-in is temporarily limited. Please wait before retrying.",
  "auth/redirect-cancelled-by-user":
    "Google did not finish returning you to Nuked.",
  "auth/invalid-credential":
    "Google’s sign-in response could not be verified. Start a new sign-in.",
};
function explain(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code && Object.hasOwn(messages, code)
    ? messages[code]
    : "Sign-in didn’t finish. Try again in a regular browser window.";
}

export function SignIn({ auth, redirect }: { auth: Auth; redirect: boolean }) {
  const [busy, setBusy] = useState(true);
  const [slow, setSlow] = useState(false);
  const [notice, tell] = useState("Checking your sign-in…");
  const current = useRef(0);
  const [attempt, count] = useState(0);
  useEffect(() => {
    const id = ++current.current;
    async function restore() {
      try {
        if (redirect) await getRedirectResult(auth);
        await auth.authStateReady();
        if (id === current.current) tell("");
      } catch (error) {
        if (id === current.current) tell(explain(error));
      } finally {
        if (id === current.current) setBusy(false);
      }
    }
    void restore();
    return () => {
      current.current++;
    };
  }, [auth, redirect]);
  useEffect(() => {
    if (!busy) return;
    const id = window.setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(id);
  }, [busy, attempt]);
  async function start() {
    const id = ++current.current;
    count(id);
    setBusy(true);
    setSlow(false);
    tell(
      redirect
        ? "Opening Google…"
        : "Waiting for Google to confirm your sign-in…",
    );
    try {
      if (redirect) await signInWithRedirect(auth, new GoogleAuthProvider());
      else await signInWithPopup(auth, new GoogleAuthProvider());
      if (id === current.current) tell("");
    } catch (e) {
      if (id === current.current && !auth.currentUser) tell(explain(e));
    } finally {
      if (id === current.current) {
        setBusy(false);
        setSlow(false);
      }
    }
  }
  return (
    <section className="access">
      <h2>Find your public profiles</h2>
      <p>Sign in to search by name or username. No file upload needed.</p>
      <button className="primary" disabled={busy && !slow} onClick={start}>
        {busy && slow ? "Restart Google sign-in" : "Continue with Google"}
      </button>
      <div role="status" aria-live="polite">
        {busy && slow
          ? "Still waiting for confirmation. If the Google window is blank, close it and restart sign-in here."
          : notice}
      </div>
      {redirect && <a href="/#/workspace">Use the popup instead</a>}
    </section>
  );
}
