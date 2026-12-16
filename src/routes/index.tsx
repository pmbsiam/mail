import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { onAuthStateChanged, type User, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Mark } from "@/components/mail/chrome";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); });
    return () => unsub();
  }, []);

  if (!ready) return <main className="grid min-h-dvh place-items-center bg-slate-100"><Mark /></main>;
  if (!user) {
    return (
      <main className="min-h-dvh bg-slate-100 grid place-items-center">
        <div className="text-center">
          <Mark />
          <h1 className="mt-4 text-2xl font-bold">Socializor Mail</h1>
          <button onClick={() => navigate({ to: "/login" })} className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-lg">Sign in</button>
        </div>
      </main>
    );
  }
  return <GmailLike email={user.email || ""} onSignOut={() => signOut(auth)} />;
}

function GmailLike({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [folder, setFolder] = useState("inbox");
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [compose, setCompose] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch(`/api/mail/inbox?email=${encodeURIComponent(email)}`);
      const d = await r.json();
      setThreads(d.threads || []);
    } catch { setThreads([]); }
    setLoading(false);
  }

  useEffect(() => { load(); }, [email]);

  async function send() {
    if (!to || !subject) return;
    setSending(true);
    try {
      await fetch("/api/mail/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: email, to, subject, body }),
      });
      setCompose(false);
      setTo(""); setSubject(""); setBody("");
      load();
    } catch {}
    setSending(false);
  }

  const folders = [
    { id: "inbox", label: "Inbox" },
    { id: "starred", label: "Starred" },
    { id: "sent", label: "Sent" },
    { id: "drafts", label: "Drafts" },
  ];

  return (
    <div className="h-dvh flex bg-slate-100">
      {/* Sidebar */}
      <aside className="w-56 bg-white border-r flex flex-col">
        <div className="p-4"><Mark /></div>
        <button onClick={() => setCompose(true)} className="mx-4 mb-4 px-4 py-3 bg-blue-600 text-white rounded-2xl font-medium">
          Compose
        </button>
        <nav className="flex-1">
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => setFolder(f.id)}
              className={`w-full text-left px-4 py-2 text-sm ${folder === f.id ? "bg-blue-100 font-semibold" : "hover:bg-slate-100"}`}
            >
              {f.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t text-xs text-slate-500">
          <p className="truncate">{email}</p>
          <button onClick={onSignOut} className="mt-2 text-blue-600">Sign out</button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col">
        <header className="bg-white border-b px-4 py-3 flex items-center justify-between">
          <h1 className="font-semibold capitalize">{folder}</h1>
          <button onClick={load} className="text-sm text-blue-600">Refresh</button>
        </header>
        <div className="flex-1 overflow-auto p-2">
          {loading && <p className="p-4 text-sm text-slate-500">Loading...</p>}
          {!loading && threads.length === 0 && (
            <p className="p-4 text-sm text-slate-500">No messages in {folder}.</p>
          )}
          {threads.map((t) => (
            <div key={t.id} className="bg-white border rounded-lg p-3 mb-2 hover:shadow-sm cursor-pointer">
              <div className="flex justify-between">
                <span className="font-medium text-sm">{t.from || "Unknown"}</span>
                <span className="text-xs text-slate-400">{t.createdAt?._seconds ? new Date(t.createdAt._seconds * 1000).toLocaleDateString() : ""}</span>
              </div>
              <p className="font-medium text-sm mt-1">{t.subject || "(no subject)"}</p>
              <p className="text-sm text-slate-600 line-clamp-1 mt-1">{t.body}</p>
            </div>
          ))}
        </div>
      </main>

      {/* Compose modal */}
      {compose && (
        <div className="fixed inset-0 bg-black/30 grid place-items-center p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex justify-between items-center px-4 py-3 border-b">
              <span className="font-medium">New message</span>
              <button onClick={() => setCompose(false)} className="text-slate-500">✕</button>
            </div>
            <div className="p-4 space-y-3">
              <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="To" className="w-full border-b py-2 outline-none" />
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="w-full border-b py-2 outline-none" />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write your message..." className="w-full h-40 border rounded p-2 outline-none" />
              <button onClick={send} disabled={sending} className="px-6 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-60">
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
