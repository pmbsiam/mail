import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mark } from "@/components/mail/chrome";
import { signInWithSocializor } from "@/lib/firebase";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Clear any old cached accounts on mount
  useEffect(() => {
    try {
      localStorage.removeItem("socializor_saved_accounts_v1");
    } catch { /* ignore */ }
  }, []);

  async function doLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await signInWithSocializor(email, password);
      navigate({ to: "/" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Login failed";
      if (msg.includes("auth/invalid-credential") || msg.includes("auth/user-not-found") || msg.includes("auth/wrong-password")) {
        setError("Wrong email or password");
      } else if (msg.includes("auth/network-request-failed")) {
        setError("Network error. Check your connection and try again.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6 py-16">
      <div className="w-full max-w-md">
        <Mark />
        <h1 className="mt-6 text-3xl font-bold">Sign in</h1>
        <p className="mt-2 text-sm text-muted">Use your Socializor account</p>

        <form onSubmit={doLogin} className="mt-8 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@socializor.xyz"
              className="w-full h-12 px-4 rounded-xl border"
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full h-12 px-4 rounded-xl border"
              required
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 bg-ink text-lime rounded-xl font-semibold disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
