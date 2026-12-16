import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { onAuthStateChanged, type User, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); });
    return () => unsub();
  }, []);
  if (!ready) return <div className="h-dvh grid place-items-center bg-slate-100">Loading...</div>;
  if (!user) return (
    <div className="h-dvh grid place-items-center bg-slate-100">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-4">Socializor Mail</h1>
        <button onClick={() => navigate({ to: "/login" })} className="px-6 py-3 bg-blue-600 text-white rounded-lg">Sign in</button>
      </div>
    </div>
  );
  return <MailUI email={user.email || ""} onSignOut={() => signOut(auth)} />;
}

const FOLDERS = [
  { id: "inbox", icon: "📥", label: "Inbox" },
  { id: "starred", icon: "⭐", label: "Starred" },
  { id: "snoozed", icon: "⏰", label: "Snoozed" },
  { id: "sent", icon: "📤", label: "Sent" },
  { id: "drafts", icon: "📝", label: "Drafts" },
  { id: "important", icon: "🏷️", label: "Important" },
  { id: "scheduled", icon: "📅", label: "Scheduled" },
  { id: "all", icon: "📧", label: "All Mail" },
  { id: "spam", icon: "⚠️", label: "Spam" },
  { id: "trash", icon: "🗑️", label: "Bin" },
];

function MailUI({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [folder, setFolder] = useState("inbox");
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [compose, setCompose] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState("general");
  const [advSearch, setAdvSearch] = useState(false);
  const [advFrom, setAdvFrom] = useState("");
  const [advTo, setAdvTo] = useState("");
  const [advSubject, setAdvSubject] = useState("");
  const [advHas, setAdvHas] = useState("");
  const [advHasNot, setAdvHasNot] = useState("");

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

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  async function send() {
    if (!to || !subject) return;
    setSending(true);
    try {
      await fetch("/api/mail/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from: email, to, subject, body }) });
      setCompose(false); setTo(""); setSubject(""); setBody(""); load();
    } catch {}
    setSending(false);
  }

  const filtered = threads.filter((t) => !search || (t.subject || "").toLowerCase().includes(search.toLowerCase()) || (t.from || "").toLowerCase().includes(search.toLowerCase()));
  const open = selected ? threads.find((t) => t.id === selected) : null;

  return (
    <div className="h-dvh flex flex-col bg-slate-50">
      {/* Top bar */}
      <header className="h-14 bg-white border-b flex items-center px-4 gap-4">
        <span className="font-bold text-lg">Mail</span>
        <div className="flex-1 max-w-xl relative">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search mail" className="w-full h-10 px-4 bg-slate-100 rounded-full outline-none" />
          <button onClick={() => setAdvSearch(true)} className="absolute right-3 top-2 text-slate-500 text-sm">⋮</button>
        </div>
        <span className="text-sm text-slate-500">{email}</span>
        <button onClick={() => setSettings(true)} className="text-slate-500">⚙️</button>
        <button onClick={onSignOut} className="text-sm text-blue-600">Sign out</button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-56 bg-white border-r flex flex-col">
          <button onClick={() => setCompose(true)} className="m-4 px-4 py-3 bg-blue-600 text-white rounded-2xl font-medium shadow">✉️ Compose</button>
          <nav className="flex-1 overflow-auto">
            {FOLDERS.map((f) => (
              <button key={f.id} onClick={() => { setFolder(f.id); setSelected(null); }} className={`w-full text-left px-4 py-2 text-sm flex items-center gap-3 ${folder === f.id ? "bg-blue-100 font-semibold rounded-r-full" : "hover:bg-slate-100"}`}>
                <span>{f.icon}</span> {f.label}
                {f.id === "inbox" && threads.length > 0 && <span className="ml-auto text-xs">{threads.length}</span>}
              </button>
            ))}
          </nav>
        </aside>

        {/* Mail list / reader */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {open ? (
            <div className="flex-1 overflow-auto bg-white">
              <div className="border-b px-4 py-2 flex items-center gap-2">
                <button onClick={() => setSelected(null)} className="p-2 hover:bg-slate-100 rounded">←</button>
                <button className="p-2 hover:bg-slate-100 rounded" title="Archive">📥</button>
                <button className="p-2 hover:bg-slate-100 rounded" title="Delete">🗑️</button>
                <button className="p-2 hover:bg-slate-100 rounded" title="Mark unread">✉️</button>
              </div>
              <div className="p-6">
                <h2 className="text-xl font-semibold">{open.subject || "(no subject)"}</h2>
                <div className="flex items-center gap-3 mt-4">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-full grid place-items-center font-medium">{(open.from || "?")[0].toUpperCase()}</div>
                  <div>
                    <p className="font-medium text-sm">{open.from}</p>
                    <p className="text-xs text-slate-500">to me</p>
                  </div>
                </div>
                <div className="mt-6 whitespace-pre-wrap text-sm">{open.body}</div>
                <div className="mt-6 flex gap-2">
                  <button className="px-4 py-2 border rounded-full text-sm hover:bg-slate-50">↩ Reply</button>
                  <button className="px-4 py-2 border rounded-full text-sm hover:bg-slate-50">→ Forward</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="bg-white border-b px-4 py-2 flex items-center gap-2">
                <button onClick={load} className="p-2 hover:bg-slate-100 rounded">🔄</button>
                <span className="text-sm text-slate-500">{filtered.length} messages</span>
              </div>
              <div className="flex-1 overflow-auto">
                {loading && <p className="p-4 text-sm text-slate-500">Loading...</p>}
                {!loading && filtered.length === 0 && <p className="p-4 text-sm text-slate-500">No messages.</p>}
                {filtered.map((t) => (
                  <div key={t.id} onClick={() => setSelected(t.id)} className="flex items-center gap-3 px-4 py-3 border-b hover:bg-slate-100 cursor-pointer bg-white">
                    <input type="checkbox" className="w-4 h-4" onClick={(e) => e.stopPropagation()} />
                    <span className="text-yellow-400">☆</span>
                    <span className="w-40 truncate font-medium text-sm">{t.from || "Unknown"}</span>
                    <span className="flex-1 truncate text-sm">{t.subject || "(no subject)"} — <span className="text-slate-500">{(t.body || "").slice(0, 60)}</span></span>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Settings */}
      {settings && (
        <div className="fixed inset-0 bg-white z-50 overflow-auto">
          <div className="max-w-4xl mx-auto p-6">
            <div className="flex justify-between items-center mb-4">
              <h1 className="text-2xl font-semibold">Settings</h1>
              <button onClick={() => setSettings(false)} className="text-slate-500">✕ Close</button>
            </div>
            <div className="flex gap-4 border-b mb-4 text-sm">
              {["General", "Labels", "Inbox", "Filters", "Forwarding", "Advanced"].map((t) => (
                <button key={t} onClick={() => setSettingsTab(t.toLowerCase())} className={`pb-2 ${settingsTab === t.toLowerCase() ? "border-b-2 border-blue-600 font-medium" : "text-slate-500"}`}>{t}</button>
              ))}
            </div>
            {settingsTab === "general" && (
              <div className="space-y-4 text-sm">
                <div className="flex"><label className="w-48">Language</label><select className="border rounded px-2 py-1"><option>English</option><option>বাংলা</option></select></div>
                <div className="flex"><label className="w-48">Maximum page size</label><select className="border rounded px-2 py-1"><option>25</option><option>50</option><option>100</option></select></div>
                <div className="flex"><label className="w-48">Undo Send</label><select className="border rounded px-2 py-1"><option>5 seconds</option><option>10 seconds</option><option>20 seconds</option></select></div>
                <div className="flex"><label className="w-48">Default reply</label><div><label className="mr-4"><input type="radio" name="reply" defaultChecked /> Reply</label><label><input type="radio" name="reply" /> Reply all</label></div></div>
              </div>
            )}
            {settingsTab === "labels" && <p className="text-sm text-slate-500">Manage labels. Create, edit, or delete labels for organizing mail.</p>}
            {settingsTab === "inbox" && <p className="text-sm text-slate-500">Inbox type and categories settings.</p>}
            {settingsTab === "filters" && <p className="text-sm text-slate-500">Create filters to automatically label, archive, or delete mail.</p>}
            {settingsTab === "forwarding" && <p className="text-sm text-slate-500">Forwarding and POP/IMAP settings.</p>}
            {settingsTab === "advanced" && <p className="text-sm text-slate-500">Advanced settings and experimental features.</p>}
          </div>
        </div>
      )}
      {/* Advanced Search */}
      {advSearch && (
        <div className="fixed inset-0 bg-black/30 grid place-items-center p-4 z-50">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl p-6">
            <h2 className="font-semibold mb-4">Search options</h2>
            <div className="space-y-3 text-sm">
              <div className="flex"><label className="w-32">From</label><input value={advFrom} onChange={(e) => setAdvFrom(e.target.value)} className="flex-1 border-b outline-none" /></div>
              <div className="flex"><label className="w-32">To</label><input value={advTo} onChange={(e) => setAdvTo(e.target.value)} className="flex-1 border-b outline-none" /></div>
              <div className="flex"><label className="w-32">Subject</label><input value={advSubject} onChange={(e) => setAdvSubject(e.target.value)} className="flex-1 border-b outline-none" /></div>
              <div className="flex"><label className="w-32">Includes the words</label><input value={advHas} onChange={(e) => setAdvHas(e.target.value)} className="flex-1 border-b outline-none" /></div>
              <div className="flex"><label className="w-32">Doesn't have</label><input value={advHasNot} onChange={(e) => setAdvHasNot(e.target.value)} className="flex-1 border-b outline-none" /></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setAdvSearch(false)} className="px-4 py-2 text-slate-600">Cancel</button>
              <button onClick={() => { setSearch(advHas || advFrom || advSubject); setAdvSearch(false); }} className="px-4 py-2 bg-blue-600 text-white rounded-lg">Search</button>
            </div>
          </div>
        </div>
      )}
      {/* Compose */}
      {compose && (
        <div className="fixed bottom-0 right-8 w-96 bg-white rounded-t-xl shadow-2xl border">
          <div className="flex justify-between items-center px-4 py-2 bg-slate-800 text-white rounded-t-xl">
            <span className="text-sm">New Message</span>
            <button onClick={() => setCompose(false)}>✕</button>
          </div>
          <div className="p-3 space-y-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="To" className="w-full border-b py-1 outline-none text-sm" />
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="w-full border-b py-1 outline-none text-sm" />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" className="w-full h-32 outline-none text-sm" />
            <button onClick={send} disabled={sending} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-60">{sending ? "Sending..." : "Send"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
