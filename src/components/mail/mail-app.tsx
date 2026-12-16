import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu, Search, X } from "lucide-react";
import { toast } from "sonner";
import { RedirectToSignIn } from "@/lib/auth/gates";
import type { AppUser } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/cn";
import {
  createLabel,
  deleteDraft,
  deleteLabel,
  getDraft,
  getNav,
  getRouteStatus,
  getSessionMail,
  getThread,
  listDrafts,
  listPeople,
  listThreads,
  mutateThreads,
  pulse,
  setBlock,
  setContact,
  updateProfile,
} from "@/lib/mail/server";
import { seedFromDraft, seedFromThread, seedNew, seedNote } from "@/lib/mail/seed";
import type { ComposeInit, FolderId, RouteStatus } from "@/lib/mail/types";
import { ClaimScreen } from "@/components/mail/claim";
import { LiveDot, Mark } from "@/components/mail/chrome";
import { Composer } from "@/components/mail/composer";
import { PeopleList } from "@/components/mail/people";
import { Reader } from "@/components/mail/reader";
import { Sidebar, type MailView } from "@/components/mail/sidebar";
import { DraftList, ThreadList } from "@/components/mail/thread-list";

const TITLES: Record<FolderId, string> = {
  inbox: "Inbox",
  starred: "Starred",
  snoozed: "Snoozed",
  sent: "Sent",
  drafts: "Drafts",
  archive: "Archive",
  spam: "Spam",
  muted: "Muted",
  trash: "Trash",
  all: "All mail",
};

const EMPTY: Record<FolderId, string> = {
  inbox: "Inbox is clear. Mail to your @socializor.xyz address lands here, including notes to yourself.",
  starred: "No starred letters yet. The star sits on each row.",
  snoozed: "Nothing snoozed. Snoozed letters come back to the inbox on their own.",
  sent: "You haven't sent anything yet. Write yourself, another @socializor.xyz address, or Gmail.",
  drafts: "No drafts.",
  archive: "Archive is empty. Archived letters leave the inbox and stay in All mail.",
  spam: "Spam is empty.",
  muted: "Nothing muted. Muted letters stay out of the inbox until someone writes again.",
  trash: "Trash is empty. Delete forever only removes the letter from your mailbox.",
  all: "No mail yet.",
};

const NOTIFY_KEY = "socializor-mail-notify";

function wantsNotify(): boolean {
  try {
    return window.localStorage.getItem(NOTIFY_KEY) === "1";
  } catch {
    return false;
  }
}

function isUnauth(err: unknown): boolean {
  return err instanceof Error && /unauthorized/i.test(err.message);
}

export function MailApp({ user }: { user: AppUser }) {
  const qc = useQueryClient();
  const [view, setView] = useState<MailView>({ kind: "folder", folder: "inbox" });
  const [threadId, setThreadId] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [menu, setMenu] = useState(false);
  const [compose, setCompose] = useState<ComposeInit | null>(null);
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const prevPulse = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const mailboxQ = useQuery({
    queryKey: ["mailbox", user.id],
    queryFn: () => getSessionMail(),
  });
  const mailbox = mailboxQ.data ?? null;
  const navQ = useQuery({
    queryKey: ["nav", user.id],
    enabled: Boolean(mailbox),
    queryFn: () => getNav(),
  });
  const draftsView = view.kind === "folder" && view.folder === "drafts";
  const peopleView = view.kind === "people";
  const threadsQ = useQuery({
    queryKey: ["threads", user.id, view, debounced],
    enabled: Boolean(mailbox) && !draftsView && !peopleView,
    queryFn: () =>
      listThreads({
        data: {
          folder: view.kind === "folder" ? view.folder : "all",
          labelId: view.kind === "label" ? view.labelId : null,
          query: debounced,
        },
      }),
  });
  const draftsQ = useQuery({
    queryKey: ["drafts", user.id],
    enabled: Boolean(mailbox) && draftsView,
    queryFn: () => listDrafts(),
  });
  const peopleQ = useQuery({
    queryKey: ["people", user.id, debounced],
    enabled: Boolean(mailbox) && peopleView,
    queryFn: () => listPeople({ data: { q: debounced } }),
  });
  const threadQ = useQuery({
    queryKey: ["thread", user.id, threadId],
    enabled: Boolean(mailbox) && Boolean(threadId),
    queryFn: () => getThread({ data: { threadId: threadId! } }),
  });
  const pulseQ = useQuery({
    queryKey: ["pulse", user.id],
    enabled: Boolean(mailbox),
    queryFn: () => pulse(),
    refetchInterval: 4000,
  });
  const routesQ = useQuery({
    queryKey: ["routes", user.id],
    enabled: Boolean(mailbox),
    queryFn: () => getRouteStatus(),
  });

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["threads", user.id] }),
      qc.invalidateQueries({ queryKey: ["nav", user.id] }),
      qc.invalidateQueries({ queryKey: ["drafts", user.id] }),
      qc.invalidateQueries({ queryKey: ["thread", user.id] }),
      qc.invalidateQueries({ queryKey: ["people", user.id] }),
    ]);
  }

  useEffect(() => {
    if (!pulseQ.data) return;
    const sig = `${pulseQ.data.rev}:${pulseQ.data.unread}`;
    if (prevPulse.current && prevPulse.current !== sig) {
      const prevUnread = Number(prevPulse.current.split(":").pop());
      void refresh();
      if (pulseQ.data.unread > prevUnread) {
        toast("New mail just landed");
        if (wantsNotify() && typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification("Socializor Mail", { body: "New mail just landed" });
          } catch {
            // Notifications can fail in embedded previews.
          }
        }
      }
    }
    prevPulse.current = sig;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseQ.data]);

  useEffect(() => {
    const n = navQ.data?.inboxUnread ?? 0;
    document.title = n > 0 ? `(${n}) Socializor Mail` : "Socializor Mail";
  }, [navQ.data?.inboxUnread]);

  const rows = (threadsQ.data ?? []).filter((row) => (unreadOnly ? row.unread : true));

  async function act(
    op: string,
    ids: string[],
    extra?: { labelId?: string | null; snoozeUntil?: string | null },
  ) {
    const res = await mutateThreads({
      data: { op, ids, labelId: extra?.labelId ?? null, snoozeUntil: extra?.snoozeUntil ?? null },
    });
    if (!res.ok) {
      toast(res.error);
      return;
    }
    if (op === "deleteForever") setThreadId((cur) => (cur && ids.includes(cur) ? null : cur));
    setChecked([]);
    await refresh();
  }

  function changeView(next: MailView) {
    setView(next);
    setThreadId(null);
    setChecked([]);
    setMenu(false);
    setUnreadOnly(false);
  }

  function openCompose(next: ComposeInit) {
    setCompose(next);
    setMenu(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setHelp((open) => !open);
        return;
      }
      if (typing || compose || settings || help) return;
      if ((e.key === "c" || e.key === "C") && mailbox) openCompose(seedNew(mailbox.signature));
      if (e.key === "/" ) {
        e.preventDefault();
        document.getElementById("mail-search")?.focus();
      }
      if (e.key === "Escape") setThreadId(null);
      if (!rows.length) return;
      const index = rows.findIndex((row) => row.id === threadId);
      if (e.key === "j" || e.key === "k") {
        const step = e.key === "j" ? 1 : -1;
        const next = rows[index < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, index + step))];
        if (next) setThreadId(next.id);
      }
      if (!threadId) return;
      if (e.key === "e") void act("archive", [threadId]);
      if (e.key === "#") void act("trash", [threadId]);
      if (e.key === "s") void act(threadQ.data?.starred ? "unstar" : "star", [threadId]);
      if (e.key === "u") {
        void act("unread", [threadId]);
        setThreadId(null);
      }
      if ((e.key === "r" || e.key === "a" || e.key === "f") && threadQ.data && mailbox) {
        const mode = e.key === "f" ? "forward" : e.key === "a" ? "replyAll" : "reply";
        openCompose(seedFromThread(threadQ.data, mode, user.id, mailbox.signature));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Firebase auth users: show UI even if mailbox backend is slow or empty
  if (mailboxQ.isPending && !mailboxQ.isFetched) {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper">
        <Mark />
      </main>
    );
  }
  // Don't redirect on unauth — Firebase user is valid
  // if (isUnauth(mailboxQ.error) || isUnauth(navQ.error)) return <RedirectToSignIn />;
  if (!mailbox) {
    return <SimpleInbox email={user.primaryEmail || ""} />;
  }

  const labels = navQ.data?.labels ?? [];
  const title =
    view.kind === "people"
      ? "People"
      : view.kind === "label"
        ? (labels.find((l) => l.id === view.labelId)?.name ?? "Label")
        : TITLES[view.folder];

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-paper text-ink">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-sheet px-2">
        <button type="button" aria-label="Open menu" className="grid size-11 place-items-center lg:hidden" onClick={() => setMenu(true)}>
          <Menu className="size-5" />
        </button>
        <span className="hidden sm:inline-flex">
          <Mark />
        </span>
        <span className="sm:hidden">
          <Mark compact />
        </span>
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            id="mail-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={peopleView ? "Search people" : "Search mail"}
            aria-label={peopleView ? "Search people" : "Search mail"}
            className="h-10 w-full rounded-full border border-line bg-paper pr-9 pl-9 text-sm outline-none focus-visible:border-ink"
          />
          {query ? (
            <button type="button" aria-label="Clear search" className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center" onClick={() => setQuery("")}>
              <X className="size-3.5" />
            </button>
          ) : null}
        </label>
        <button type="button" aria-label="Shortcuts" onClick={() => setHelp(true)} className="hidden h-10 px-2 text-sm font-semibold text-muted sm:inline">
          ?
        </button>
        <span className="hidden pr-2 sm:inline-flex">
          <LiveDot />
        </span>
      </header>
      {checked.length && !peopleView && !draftsView ? (
        <div className="flex h-12 shrink-0 items-center gap-2 overflow-x-auto border-b border-line bg-lime px-3">
          <span className="shrink-0 text-sm font-semibold tabular-nums">{checked.length} selected</span>
          <BarBtn label="All" onClick={() => setChecked(rows.map((r) => r.id))} />
          <BarBtn label="Archive" onClick={() => void act("archive", checked)} />
          <BarBtn label="Trash" onClick={() => void act("trash", checked)} />
          <BarBtn label="Read" onClick={() => void act("read", checked)} />
          <BarBtn label="Unread" onClick={() => void act("unread", checked)} />
          <BarBtn label="Spam" onClick={() => void act("spam", checked)} />
          <BarBtn label="Mute" onClick={() => void act("mute", checked)} />
          {view.kind === "folder" && view.folder === "trash" ? (
            <BarBtn label="Delete forever" onClick={() => void act("deleteForever", checked)} />
          ) : null}
          <BarBtn label="Clear" onClick={() => setChecked([])} />
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        <Sidebar
          view={view}
          nav={navQ.data}
          address={mailbox.address}
          open={menu}
          onView={changeView}
          onCompose={() => openCompose(seedNew(mailbox.signature))}
          onNote={() => openCompose(seedNote(mailbox.address, mailbox.signature))}
          onSettings={() => {
            setSettings(true);
            setMenu(false);
          }}
          onCreateLabel={(name) => {
            void createLabel({ data: { name } }).then((res) => {
              if (!res.ok) toast(res.error);
              else void qc.invalidateQueries({ queryKey: ["nav", user.id] });
            });
          }}
          onDeleteLabel={(id) => {
            void deleteLabel({ data: { id } }).then(() => {
              if (view.kind === "label" && view.labelId === id) changeView({ kind: "folder", folder: "inbox" });
              void qc.invalidateQueries({ queryKey: ["nav", user.id] });
              void qc.invalidateQueries({ queryKey: ["threads", user.id] });
            });
          }}
          onClose={() => setMenu(false)}
        />
        <div
          className={cn(
            "h-full min-h-0 min-w-0 flex-col md:flex md:w-96 md:flex-none",
            threadId && !peopleView ? "hidden" : "flex w-full flex-1",
          )}
        >
          {peopleView ? (
            <PeopleList
              people={peopleQ.data ?? []}
              loading={peopleQ.isPending}
              query={debounced}
              onWrite={(address) => openCompose({ ...seedNew(mailbox.signature), to: [address] })}
              onSave={(id, saved) => {
                void setContact({ data: { userId: id, saved } }).then((res) => {
                  if (!res.ok) toast(res.error);
                  else void qc.invalidateQueries({ queryKey: ["people", user.id] });
                });
              }}
              onBlock={(id, blocked) => {
                void setBlock({ data: { userId: id, blocked } }).then((res) => {
                  if (!res.ok) toast(res.error);
                  else {
                    toast(blocked ? "Blocked. Their mail goes to spam." : "Unblocked");
                    void refresh();
                  }
                });
              }}
            />
          ) : draftsView ? (
            <DraftList
              drafts={draftsQ.data ?? []}
              loading={draftsQ.isPending}
              onOpen={(id) => {
                void getDraft({ data: { id } }).then((draft) => {
                  if (draft) openCompose(seedFromDraft(draft));
                  else toast("That draft is gone.");
                });
              }}
              onDelete={(id) => {
                void deleteDraft({ data: { id } }).then(() => {
                  void qc.invalidateQueries({ queryKey: ["drafts", user.id] });
                  void qc.invalidateQueries({ queryKey: ["nav", user.id] });
                });
              }}
            />
          ) : (
            <ThreadList
              title={debounced ? `Search · ${title}` : title}
              rows={rows}
              labels={labels}
              me={user.id}
              selectedId={threadId}
              checked={checked}
              loading={threadsQ.isPending}
              unreadOnly={unreadOnly}
              onToggleUnread={() => setUnreadOnly((on) => !on)}
              empty={
                debounced
                  ? `Nothing in ${title.toLowerCase()} matches “${debounced}”.`
                  : unreadOnly
                    ? "No unread letters in this view."
                    : view.kind === "folder"
                      ? EMPTY[view.folder]
                      : "Nothing with this label."
              }
              emptyAction={
                view.kind === "folder" && view.folder === "inbox" && !debounced && !unreadOnly
                  ? { label: "Note to self", onClick: () => openCompose(seedNote(mailbox.address, mailbox.signature)) }
                  : undefined
              }
              onOpen={setThreadId}
              onToggleCheck={(id) =>
                setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
              }
              onToggleStar={(id, starred) => void act(starred ? "star" : "unstar", [id])}
            />
          )}
          {view.kind === "folder" && view.folder === "inbox" && (navQ.data?.inboxUnread ?? 0) > 0 ? (
            <button
              type="button"
              className="h-11 shrink-0 border-t border-line text-sm font-semibold"
              onClick={() => void act("readAll", [])}
            >
              Mark all read
            </button>
          ) : null}
        </div>
        <div className={cn("min-h-0 min-w-0 flex-1", threadId && !peopleView ? "flex" : "hidden md:flex")}>
          <Reader
            thread={threadQ.data}
            labels={labels}
            loading={Boolean(threadId) && threadQ.isPending}
            me={user.id}
            blockedIds={navQ.data?.blockedIds ?? []}
            onBack={() => setThreadId(null)}
            onReply={() => threadQ.data && openCompose(seedFromThread(threadQ.data, "reply", user.id, mailbox.signature))}
            onReplyAll={() =>
              threadQ.data && openCompose(seedFromThread(threadQ.data, "replyAll", user.id, mailbox.signature))
            }
            onForward={() =>
              threadQ.data && openCompose(seedFromThread(threadQ.data, "forward", user.id, mailbox.signature))
            }
            onStar={() => threadId && void act(threadQ.data?.starred ? "unstar" : "star", [threadId])}
            onArchive={() => threadId && void act("archive", [threadId])}
            onTrash={() => threadId && void act("trash", [threadId])}
            onSpam={() => threadId && void act(threadQ.data?.box === "spam" ? "inbox" : "spam", [threadId])}
            onInbox={() => threadId && void act("inbox", [threadId])}
            onUnread={() => {
              if (!threadId) return;
              void act("unread", [threadId]);
              setThreadId(null);
            }}
            onSnooze={(iso) => threadId && void act("snooze", [threadId], { snoozeUntil: iso })}
            onToggleLabel={(labelId, on) => threadId && void act(on ? "label" : "unlabel", [threadId], { labelId })}
            onImportant={() => threadId && void act(threadQ.data?.important ? "unimportant" : "important", [threadId])}
            onMute={() => threadId && void act(threadQ.data?.muted ? "unmute" : "mute", [threadId])}
            onBlock={(id, blocked) => {
              void setBlock({ data: { userId: id, blocked } }).then((res) => {
                if (!res.ok) toast(res.error);
                else {
                  toast(blocked ? "Blocked. New mail from them goes to spam." : "Unblocked");
                  void qc.invalidateQueries({ queryKey: ["nav", user.id] });
                }
              });
            }}
          />
        </div>
      </div>
      {compose ? (
        <Composer
          init={compose}
          onClose={() => {
            setCompose(null);
            void refresh();
          }}
          onSent={(id) => {
            setCompose(null);
            setView({ kind: "folder", folder: "sent" });
            setThreadId(id);
            void refresh();
          }}
        />
      ) : null}
      {settings ? (
        <Settings
          name={mailbox.displayName}
          signature={mailbox.signature}
          address={mailbox.address}
          awayOn={mailbox.awayOn}
          awayBody={mailbox.awayBody}
          routes={routesQ.data}
          onClose={() => setSettings(false)}
          onSave={async (displayName, signature, awayOn, awayBody) => {
            const res = await updateProfile({ data: { displayName, signature, awayOn, awayBody } });
            if (!res.ok) {
              toast(res.error);
              return;
            }
            qc.setQueryData(["mailbox", user.id], res.mailbox);
            setSettings(false);
            toast("Profile saved");
          }}
        />
      ) : null}
      {help ? <Shortcuts onClose={() => setHelp(false)} /> : null}
    </div>
  );
}

function RouteLine({ label, on }: { label: string; on: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
      <span>{label}</span>
      <span className={on ? "font-semibold text-ink" : "text-muted"}>{on ? "Ready" : "Needs mail host"}</span>
    </li>
  );
}

function BarBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-8 shrink-0 rounded-full bg-ink px-3 text-xs font-semibold text-lime">
      {label}
    </button>
  );
}

function Settings({
  name,
  signature,
  address,
  awayOn,
  awayBody,
  routes,
  onClose,
  onSave,
}: {
  name: string;
  signature: string;
  address: string;
  awayOn: boolean;
  awayBody: string;
  routes?: RouteStatus;
  onClose: () => void;
  onSave: (name: string, signature: string, awayOn: boolean, awayBody: string) => Promise<void>;
}) {
  const [nextName, setNextName] = useState(name);
  const [nextSig, setNextSig] = useState(signature);
  const [nextAway, setNextAway] = useState(awayOn);
  const [nextAwayBody, setNextAwayBody] = useState(awayBody);
  const [alerts, setAlerts] = useState(wantsNotify);
  const [saving, setSaving] = useState(false);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
      <form
        className="max-h-dvh w-full max-w-md overflow-y-auto rounded-2xl bg-sheet p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setSaving(true);
          void onSave(nextName, nextSig, nextAway, nextAwayBody).finally(() => setSaving(false));
        }}
      >
        <h2 className="font-display text-2xl font-extrabold">Your mailbox</h2>
        <button
          type="button"
          className="mt-2 text-left text-sm text-muted"
          onClick={() => {
            void navigator.clipboard.writeText(address).then(() => toast("Address copied"));
          }}
        >
          {address}
        </button>
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          <RouteLine label="You → you" on />
          <RouteLine label="You → other @socializor.xyz" on />
          <RouteLine label="You → Gmail and other apps" on={Boolean(routes?.outbound)} />
          <RouteLine label="Outside → your inbox" on={Boolean(routes?.inbound)} />
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          This mailbox is {address || "name@socializor.xyz"} on {routes?.host ?? "mail.socializor.xyz"}. Notes to
          yourself and other Socializor addresses deliver here. Gmail sends and incoming outside mail use the
          socializor.xyz mail host.
        </p>
        <label className="mt-4 block text-sm font-semibold">
          Display name
          <input
            value={nextName}
            onChange={(e) => setNextName(e.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border border-line bg-paper px-3 font-normal outline-none focus-visible:border-ink"
          />
        </label>
        <label className="mt-3 block text-sm font-semibold">
          Signature
          <textarea
            value={nextSig}
            onChange={(e) => setNextSig(e.target.value)}
            maxLength={500}
            className="mt-1 min-h-28 w-full rounded-xl border border-line bg-paper px-3 py-2 font-normal outline-none focus-visible:border-ink"
          />
        </label>
        <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={nextAway} onChange={(e) => setNextAway(e.target.checked)} className="size-4" />
          Away reply
        </label>
        <p className="text-xs text-muted">The first letter from another Socializor address gets this note back.</p>
        <textarea
          value={nextAwayBody}
          onChange={(e) => setNextAwayBody(e.target.value)}
          maxLength={500}
          placeholder="I'm away. I'll read this when I'm back."
          className="mt-2 min-h-24 w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm font-normal outline-none focus-visible:border-ink"
        />
        <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            checked={alerts}
            onChange={(e) => {
              const on = e.target.checked;
              if (!on) {
                setAlerts(false);
                try {
                  window.localStorage.setItem(NOTIFY_KEY, "0");
                } catch {
                  // ignore
                }
                return;
              }
              if (typeof Notification === "undefined") {
                toast("This browser can't show alerts.");
                return;
              }
              void Notification.requestPermission().then((result) => {
                const ok = result === "granted";
                setAlerts(ok);
                try {
                  window.localStorage.setItem(NOTIFY_KEY, ok ? "1" : "0");
                } catch {
                  // ignore
                }
                if (!ok) toast("Alerts stay off until the browser allows them.");
              });
            }}
          />
          Alert when new mail lands
        </label>
        <div className="mt-4 flex gap-2">
          <button type="submit" disabled={saving} className="min-h-11 flex-1 rounded-xl bg-ink text-sm font-semibold text-lime disabled:opacity-60">
            {saving ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-semibold">
            Close
          </button>
        </div>
      </form>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["C", "Compose"],
  ["/", "Search"],
  ["J / K", "Next / previous"],
  ["R", "Reply"],
  ["A", "Reply all"],
  ["F", "Forward"],
  ["E", "Archive"],
  ["#", "Trash"],
  ["S", "Star"],
  ["U", "Mark unread"],
  ["Esc", "Close letter"],
  ["?", "This list"],
];

function Shortcuts({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-sheet p-5">
        <h2 className="font-display text-2xl font-extrabold">Shortcuts</h2>
        <ul className="mt-4 divide-y divide-line">
          {SHORTCUTS.map(([key, label]) => (
            <li key={key} className="flex items-center justify-between gap-4 py-2 text-sm">
              <span>{label}</span>
              <span className="rounded-md bg-sand px-2 py-1 font-semibold">{key}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className="mt-4 min-h-11 w-full rounded-xl bg-ink text-sm font-semibold text-lime">
          Close
        </button>
      </div>
    </div>
  );
}

function SimpleInbox({ email }: { email: string }) {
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
    <main className="min-h-dvh bg-paper p-6">
      <div className="max-w-2xl mx-auto">
        <Mark />
        <h1 className="mt-4 text-2xl font-bold">Inbox</h1>
        <p className="text-sm text-muted mb-6">{email}</p>
        {loading && <p className="text-sm">Loading...</p>}
        {!loading && threads.length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
        <div className="space-y-3">
          {threads.map((t: any) => (
            <div key={t.id} className="border rounded-xl p-4">
              <p className="font-medium">{t.subject}</p>
              <p className="text-xs text-muted">{t.sender_address}</p>
              <p className="mt-2 text-sm line-clamp-2">{t.body}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
