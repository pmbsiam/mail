import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  Ban,
  ChevronLeft,
  Clock,
  Forward,
  Mail,
  Paperclip,
  Reply,
  ReplyAll,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { displaySubject, formatBytes, formatFull } from "@/lib/mail/format";
import { getAttachment } from "@/lib/mail/server";
import type { AttachmentMeta, Label, MailMessage, ThreadDetail } from "@/lib/mail/types";
import { Avatar } from "@/components/mail/chrome";

export function Reader({
  thread,
  labels,
  loading,
  me,
  onBack,
  onReply,
  onReplyAll,
  onForward,
  onStar,
  onArchive,
  onTrash,
  onSpam,
  onInbox,
  onUnread,
  onSnooze,
  onToggleLabel,
  onImportant,
  onMute,
  onBlock,
  blockedIds,
}: {
  thread: ThreadDetail | null | undefined;
  labels: Label[];
  loading: boolean;
  me: string;
  onBack: () => void;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  onStar: () => void;
  onArchive: () => void;
  onTrash: () => void;
  onSpam: () => void;
  onInbox: () => void;
  onUnread: () => void;
  onSnooze: (iso: string) => void;
  onToggleLabel: (labelId: string, on: boolean) => void;
  onImportant: () => void;
  onMute: () => void;
  onBlock: (userId: string, blocked: boolean) => void;
  blockedIds: string[];
}) {
  const [menu, setMenu] = useState<"snooze" | "label" | null>(null);
  if (loading) {
    return (
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-paper">
        <p className="px-6 py-10 text-sm text-muted">Opening the letter…</p>
      </section>
    );
  }
  if (!thread) {
    return (
      <section className="hidden min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-paper px-8 text-center md:flex">
        <Mail className="size-8 text-muted" />
        <h2 className="mt-4 font-display text-2xl font-extrabold text-balance">Pick a letter</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-pretty text-muted">
          Letters from you, other @socializor.xyz addresses, and outside inboxes show up here.
        </p>
      </section>
    );
  }
  const last = thread.messages.length - 1;
  const other = [...thread.messages].reverse().find((message) => message.sender.userId !== me)?.sender;
  const blocked = other ? blockedIds.includes(other.userId) : false;
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-paper">
      <header className="flex shrink-0 items-center gap-1 border-b border-line px-2 py-2">
        <button type="button" aria-label="Back" onClick={onBack} className="grid size-11 place-items-center md:hidden">
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate px-1 font-display text-lg font-extrabold">
          {displaySubject(thread.subject)}
        </h2>
        <IconBtn label={thread.starred ? "Unstar" : "Star"} onClick={onStar}>
          <Star className={cn("size-4", thread.starred && "fill-ink")} />
        </IconBtn>
        <IconBtn label="Archive" onClick={onArchive}>
          <Archive className="size-4" />
        </IconBtn>
        <IconBtn label="Trash" onClick={onTrash}>
          <Trash2 className="size-4" />
        </IconBtn>
        <IconBtn label="Snooze" onClick={() => setMenu(menu === "snooze" ? null : "snooze")}>
          <Clock className="size-4" />
        </IconBtn>
        <IconBtn label="Labels" onClick={() => setMenu(menu === "label" ? null : "label")}>
          <Tag className="size-4" />
        </IconBtn>
      </header>
      {menu === "snooze" ? (
        <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
          <SnoozeChip label="Later today" hours={3} onPick={onSnooze} />
          <SnoozeChip label="Tomorrow morning" hours={18} onPick={onSnooze} />
          <SnoozeChip label="Next week" hours={24 * 7} onPick={onSnooze} />
          <CustomSnooze onPick={onSnooze} />
        </div>
      ) : null}
      {menu === "label" ? (
        <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
          {labels.length === 0 ? <p className="text-sm text-muted">Create a label in the sidebar.</p> : null}
          {labels.map((label) => {
            const on = thread.labelIds.includes(label.id);
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => onToggleLabel(label.id, !on)}
                className={cn(
                  "min-h-9 rounded-full px-3 text-sm",
                  on ? "bg-ink text-lime" : "bg-sand text-ink",
                )}
              >
                {label.name}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-8">
        <div className="mb-4 flex flex-wrap gap-2">
          <TextBtn onClick={onReply}>Reply</TextBtn>
          <TextBtn onClick={onReplyAll}>Reply all</TextBtn>
          <TextBtn onClick={onForward}>Forward</TextBtn>
          <TextBtn onClick={onUnread}>Mark unread</TextBtn>
          <TextBtn onClick={onSpam}>{thread.box === "spam" ? "Not spam" : "Spam"}</TextBtn>
          {thread.box !== "inbox" ? <TextBtn onClick={onInbox}>Move to inbox</TextBtn> : null}
          <TextBtn onClick={onImportant}>{thread.important ? "Not important" : "Important"}</TextBtn>
          <TextBtn onClick={onMute}>{thread.muted ? "Unmute" : "Mute"}</TextBtn>
          {other && !other.userId.startsWith("ext:") ? (
            <TextBtn onClick={() => onBlock(other.userId, !blocked)}>{blocked ? `Unblock ${other.name}` : `Block ${other.name}`}</TextBtn>
          ) : null}
        </div>
        <ol className="space-y-3">
          {thread.messages.map((message, index) => (
            <MessageCard key={message.id} message={message} me={me} open={index === last} />
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2 pb-8">
          <button type="button" onClick={onReply} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-sheet px-4 text-sm font-semibold">
            <Reply className="size-4" /> Reply
          </button>
          <button type="button" onClick={onReplyAll} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-sheet px-4 text-sm font-semibold">
            <ReplyAll className="size-4" /> Reply all
          </button>
          <button type="button" onClick={onForward} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-sheet px-4 text-sm font-semibold">
            <Forward className="size-4" /> Forward
          </button>
        </div>
      </div>
    </section>
  );
}

function TextBtn({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-9 rounded-full bg-sand px-3 text-xs font-semibold text-ink hover:bg-line">
      {children}
    </button>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-11 place-items-center rounded-lg hover:bg-sand">
      {children}
    </button>
  );
}

function CustomSnooze({ onPick }: { onPick: (iso: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value) return;
        const when = new Date(value);
        if (Number.isNaN(when.getTime())) return;
        onPick(when.toISOString());
      }}
    >
      <input
        type="datetime-local"
        aria-label="Snooze until"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="min-h-9 rounded-full border border-line bg-sheet px-3 text-sm"
      />
      <button type="submit" className="min-h-9 rounded-full bg-ink px-3 text-sm font-semibold text-lime">
        Set
      </button>
    </form>
  );
}

function SnoozeChip({ label, hours, onPick }: { label: string; hours: number; onPick: (iso: string) => void }) {
  return (
    <button
      type="button"
      className="min-h-9 rounded-full bg-sand px-3 text-sm"
      onClick={() => onPick(new Date(Date.now() + hours * 3600_000).toISOString())}
    >
      {label}
    </button>
  );
}

function MessageCard({ message, me, open }: { message: MailMessage; me: string; open: boolean }) {
  const [expanded, setExpanded] = useState(open);
  const mine = message.sender.userId === me;
  const tone = mine ? "lime" : "ink";
  return (
    <li className="rounded-2xl border border-line bg-sheet">
      <button type="button" onClick={() => setExpanded((v) => !v)} className="flex w-full items-start gap-3 px-4 py-3 text-left">
        <Avatar name={message.sender.name} tone={tone} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-semibold">{message.sender.name}</span>
            <span className="shrink-0 text-xs tabular-nums text-muted">{formatFull(message.createdAt)}</span>
          </span>
          <span className="block truncate text-xs text-muted">
            {expanded
              ? `To ${message.to.map((p) => p.address).join(", ") || "—"}`
              : message.body.replace(/\s+/g, " ").slice(0, 90) || "Empty letter"}
          </span>
        </span>
      </button>
      {expanded ? (
        <div className="px-4 pb-4 pl-16">
          {message.cc.length ? (
            <p className="mb-2 text-xs text-muted">Cc {message.cc.map((p) => p.address).join(", ")}</p>
          ) : null}
          {message.bcc.length ? (
            <p className="mb-2 text-xs text-muted">Bcc {message.bcc.map((p) => p.address).join(", ")}</p>
          ) : null}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-pretty break-words">{message.body || "—"}</p>
          {message.attachments.length ? (
            <ul className="mt-4 flex flex-col gap-2">
              {message.attachments.map((file) => (
                <FileChip key={file.id} file={file} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function FileChip({ file }: { file: AttachmentMeta }) {
  const [on, setOn] = useState(false);
  const query = useQuery({
    queryKey: ["file", file.id],
    enabled: on,
    queryFn: () => getAttachment({ data: { id: file.id } }),
  });
  const data = query.data;
  const href = data ? `data:${data.mime};base64,${data.dataBase64}` : undefined;
  const image = data && data.mime.startsWith("image/");
  return (
    <li className="rounded-xl border border-line bg-paper p-3">
      <button type="button" onClick={() => setOn(true)} className="flex w-full items-center gap-2 text-left text-sm">
        <Paperclip className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-medium">{file.filename}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted">{formatBytes(file.sizeBytes)}</span>
      </button>
      {query.isError ? <p className="mt-2 text-xs text-muted">Couldn't open that file.</p> : null}
      {image && href ? <img src={href} alt="" className="mt-3 max-h-64 rounded-lg" /> : null}
      {data && href ? (
        <a href={href} download={data.filename} className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold underline-offset-4 hover:underline">
          Download
        </a>
      ) : null}
    </li>
  );
}
