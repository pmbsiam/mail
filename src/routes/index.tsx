import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Mark } from "@/components/mail/chrome";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setReady(true);
    });
    return () => unsub();
  }, []);

  if (!ready) return <main className="grid min-h-dvh place-items-center"><Mark /></main>;
  if (!user) {
    return (
      <main className="min-h-dvh bg-paper p-6">
        <div className="max-w-2xl mx-auto text-center">
          <Mark />
          <h1 className="mt-4 text-2xl font-bold">Socializor Mail</h1>
          <p className="mt-2 text-sm text-muted">Sign in to see your inbox</p>
          <button onClick={() => navigate({ to: "/login" })} className="mt-6 px-6 py-3 bg-ink text-lime rounded-xl">
            Sign in
          </button>
        </div>
      </main>
    );
  }

  return <Inbox email={user.email || ""} />;
}

function Inbox({ email }: { email: string }) {
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!email) { setLoading(false); return; }
    fetch(`/api/mail/inbox?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => { setThreads(d.threads || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [email]);

  return (
    <main className="min-h-dvh bg-paper">
      <header className="border-b bg-white px-4 py-3 flex items-center justify-between">
        <Mark />
        <span className="text-sm text-muted">{email}</span>
      </header>
      <div className="max-w-3xl mx-auto p-4">
        <h1 className="text-xl font-bold mb-4">Inbox</h1>
        {loading && <p className="text-sm">Loading...</p>}
        {!loading && threads.length === 0 && (
          <p className="text-sm text-muted">No messages yet. Mail sent to {email} will appear here.</p>
        )}
        <div className="space-y-2">
          {threads.map((t: any) => (
            <div key={t.id} className="border rounded-xl p-4 bg-white hover:bg-slate-50">
              <div className="flex justify-between">
                <p className="font-medium">{t.subject || "(no subject)"}</p>
                <span className="text-xs text-muted">{t.from}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600 line-clamp-2">{t.body}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
