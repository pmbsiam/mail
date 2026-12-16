import { useEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Mark } from "@/components/mail/chrome";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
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
  if (!user) return <Navigate to="/login" />;

  return <SimpleInbox email={user.email || ""} />;
}

function SimpleInbox({ email }: { email: string }) {
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!email) { setLoading(false); return; }
    fetch(`/api/mail/inbox?email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => { setThreads(d.threads || []); setLoading(false); })
      .catch((e) => { setErr(e.message); setLoading(false); });
  }, [email]);

  return (
    <main className="min-h-dvh bg-paper p-6">
      <div className="max-w-2xl mx-auto">
        <Mark />
        <h1 className="mt-4 text-2xl font-bold">Inbox</h1>
        <p className="text-sm text-muted mb-6">{email}</p>
        {loading && <p className="text-sm">Loading...</p>}
        {err && <p className="text-sm text-red-600">{err}</p>}
        {!loading && threads.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
        <div className="space-y-3">
          {threads.map((t: any) => (
            <div key={t.id} className="border rounded-xl p-4 bg-white">
              <p className="font-medium">{t.subject}</p>
              <p className="text-xs text-muted">{t.from}</p>
              <p className="mt-2 text-sm line-clamp-3">{t.body}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
