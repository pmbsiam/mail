import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mark } from "@/components/mail/chrome";
import { signInWithSocializor } from "@/lib/firebase";

const SAVED_KEY = "socializor_saved_accounts_v1";

interface SavedAccount {
  email: string;
  lastUsed: number;
}

function loadSaved(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SavedAccount[];
    return Array.isArray(list) ? list.sort((a, b) => b.lastUsed - a.lastUsed) : [];
  } catch {
    return [];
  }
}

function saveAccount(email: string) {
  const list = loadSaved().filter((a) => a.email !== email);
  list.unshift({ email, lastUsed: Date.now() });
  localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 8)));
}

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const navigate = useNavigate();
  const [saved, setSaved] = useState<SavedAccount[]>([]);
  const [view, setView] = useState<"picker" | "password">("picker");
  const [selected, setSelected] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setSaved(loadSaved()), []);

  async function doLogin(email: string, pwd: string) {
    setLoading(true);
    setError("");
    try {
      await signInWithSocializor(email, pwd);
      saveAccount(email);
      navigate({ to: "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6 py-16">
      <div className="w-full max-w-md">
        <Mark />
        <h1 className="mt-6 text-3xl font-bold">Sign in with Socializor</h1>

        {view === "picker" && (
          <div className="mt-8 space-y-2">
            {saved.map((acc) => (
              <button
                key={acc.email}
                onClick={() => { setSelected(acc.email); setView("password"); }}
                className="w-full text-left p-3 rounded-xl border hover:bg-sand"
              >
                {acc.email}
              </button>
            ))}
            <button onClick={() => setView("password")} className="w-full text-sm text-blue-600 py-3">
              Use another account
            </button>
          </div>
        )}

        {view === "password" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void doLogin(selected, password);
            }}
            className="mt-8 space-y-4"
          >
            <input
              type="email"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              placeholder="name@socializor.xyz"
              className="w-full h-12 px-4 rounded-xl border"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full h-12 px-4 rounded-xl border"
              required
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-between">
              <button type="button" onClick={() => setView("picker")} className="text-sm text-blue-600">Back</button>
              <button type="submit" disabled={loading} className="px-6 py-2 bg-ink text-lime rounded-xl">
                {loading ? "..." : "Sign in"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
// Socializor login only - Tue Dec 15 09:34:44 UTC 2026
