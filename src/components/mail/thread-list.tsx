import { Paperclip, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { displayAddress } from "@/lib/mail/address";
import { displaySubject, formatMailTime } from "@/lib/mail/format";
import type { DraftSummary, Label, ThreadRow } from "@/lib/mail/types";

export function ThreadList({
  title,
  rows,
  labels,
  me,
  selectedId,
  checked,
  loading,
  empty,
  emptyAction,
  unreadOnly,
  onToggleUnread,
  onOpen,
  onToggleCheck,
  onToggleStar,
}: {
  title: string;
  rows: ThreadRow[];
  labels: Label[];
  me: string;
  selectedId: string | null;
  checked: string[];
  loading: boolean;
  empty: string;
  emptyAction?: { label: string; onClick: () => void };
  unreadOnly: boolean;
  onToggleUnread: () => void;
  onOpen: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onToggleStar: (id: string, starred: boolean) => void;
}) {
  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-sheet md:border-r md:border-line">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
        <h2 className="min-w-0 truncate font-display text-lg font-extrabold">{title}</h2>
        <button
          type="button"
          onClick={onToggleUnread}
          aria-pressed={unreadOnly}
          className={cn(
            "shrink-0 rounded-full px-3 text-xs font-semibold",
            unreadOnly ? "bg-ink text-lime" : "text-muted",
          )}
        >
          Unread
        </button>
        <span className="text-xs tabular-nums text-muted">{loading ? "…" : rows.length}</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <ul className="px-3">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="animate-pulse border-b border-line py-4">
                <div className="h-3 w-32 rounded bg-sand" />
                <div className="mt-2 h-3 w-48 rounded bg-sand" />
              </li>
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <div className="px-5 py-16">
            <p className="text-sm leading-relaxed text-pretty text-muted">{empty}</p>
            {emptyAction ? (
              <button
                type="button"
                onClick={emptyAction.onClick}
                className="mt-4 min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-lime"
              >
                {emptyAction.label}
              </button>
            ) : null}
          </div>
        ) : (
          <ul>
            {rows.map((row) => {
              const labelSet = labels.filter((l) => row.labelIds.includes(l.id));
              const mine = row.senderUserId === me;
              const who = mine ? `To: ${row.toName ?? "me"}` : row.senderName;
              const active = selectedId === row.id;
              return (
                <li key={row.id} className={cn("border-b border-line", active && "bg-sand")}>
                  <div className="flex items-stretch">
                    {row.important ? <span className="w-1 shrink-0 bg-lime" aria-hidden="true" /> : null}
                    <div className="flex min-w-0 flex-1 items-start gap-2 px-3 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${displaySubject(row.subject)}`}
                        checked={checked.includes(row.id)}
                        onChange={() => onToggleCheck(row.id)}
                        className="mt-1 size-4 shrink-0"
                      />
                      <button
                        type="button"
                        onClick={() => onToggleStar(row.id, !row.starred)}
                        aria-label={row.starred ? "Unstar" : "Star"}
                        className="mt-0.5 grid size-8 shrink-0 place-items-center"
                      >
                        <Star className={cn("size-4", row.starred ? "fill-ink text-ink" : "text-muted")} />
                      </button>
                      <button type="button" onClick={() => onOpen(row.id)} className="min-w-0 flex-1 text-left">
                        <span className="flex items-baseline gap-2">
                          <span className={cn("min-w-0 flex-1 truncate text-sm", row.unread ? "font-semibold" : "text-muted")}>
                            {who}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted">{formatMailTime(row.lastMessageAt)}</span>
                        </span>
                        <span className={cn("mt-0.5 block truncate text-sm", row.unread ? "font-semibold" : "")}>
                          {displaySubject(row.subject)}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                          {row.hasAttachment ? <Paperclip className="size-3 shrink-0" /> : null}
                          <span className="truncate">
                            {row.snippet || "No message body"}
                            {row.messageCount > 1 ? ` · ${row.messageCount}` : ""}
                          </span>
                        </span>
                        {labelSet.length ? (
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {labelSet.map((l) => (
                              <span key={l.id} className="rounded-full bg-sand px-2 py-0.5 text-xs text-ink">
                                {l.name}
                              </span>
                            ))}
                          </span>
                        ) : null}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function DraftList({
  drafts,
  loading,
  onOpen,
  onDelete,
}: {
  drafts: DraftSummary[];
  loading: boolean;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-sheet md:border-r md:border-line">
      <header className="flex h-12 shrink-0 items-center px-4">
        <h2 className="font-display text-lg font-extrabold">Drafts</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <p className="px-4 py-8 text-sm text-muted">Loading drafts…</p>
        ) : drafts.length === 0 ? (
          <p className="px-5 py-16 text-sm text-muted">No drafts. Compose will keep one if you step away.</p>
        ) : (
          <ul>
            {drafts.map((draft) => (
              <li key={draft.id} className="flex items-stretch border-b border-line">
                <button type="button" onClick={() => onOpen(draft.id)} className="min-w-0 flex-1 px-4 py-3 text-left">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{displaySubject(draft.subject)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">{formatMailTime(draft.updatedAt)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {draft.to.length ? `To ${draft.to.map((address) => displayAddress(address)).join(", ")}` : "No recipients"}
                    {draft.snippet ? ` — ${draft.snippet}` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Delete draft"
                  onClick={() => onDelete(draft.id)}
                  className="grid w-12 shrink-0 place-items-center text-muted hover:text-ink"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
