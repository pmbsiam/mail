import { useEffect, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { addressError, displayAddress, parseRoute } from "@/lib/mail/address";
import { formatBytes } from "@/lib/mail/format";
import { addAttachment, listPeople, removeAttachment, saveDraft, searchPeople, sendMail } from "@/lib/mail/server";
import type { AttachmentMeta, ComposeInit, Person } from "@/lib/mail/types";

const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/csv,application/json,application/zip";

type LocalFile = AttachmentMeta & { carried?: boolean };

export function Composer({
  init,
  onClose,
  onSent,
}: {
  init: ComposeInit;
  onClose: () => void;
  onSent: (threadId: string) => void;
}) {
  const [to, setTo] = useState(init.to);
  const [cc, setCc] = useState(init.cc);
  const [bcc, setBcc] = useState(init.bcc);
  const [showCc, setShowCc] = useState(init.cc.length > 0 || init.bcc.length > 0);
  const [subject, setSubject] = useState(init.subject);
  const [body, setBody] = useState(init.body);
  const [files, setFiles] = useState<LocalFile[]>(
    init.attachments.map((file) => ({ ...file, carried: init.mode === "forward" })),
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "sending" | "undo">("idle");
  const [error, setError] = useState<string | null>(null);
  const draftId = useRef<string | null>(init.draftId);
  const fields = useRef({ to, cc, bcc, subject, body });
  fields.current = { to, cc, bcc, subject, body };
  const filesRef = useRef(files);
  filesRef.current = files;
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function persist(): Promise<string | null> {
    const f = fields.current;
    setStatus("saving");
    const res = await saveDraft({
      data: {
        id: draftId.current,
        threadId: init.threadId,
        to: f.to,
        cc: f.cc,
        bcc: f.bcc,
        subject: f.subject,
        body: f.body,
      },
    });
    if (!alive.current) {
      if (res.ok) void deleteQuiet(res.id);
      return null;
    }
    if (!res.ok) {
      setStatus("idle");
      setError(res.error);
      return null;
    }
    draftId.current = res.id;
    setStatus("saved");
    return res.id;
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (status === "undo" || status === "sending") return;
      const f = fields.current;
      const empty = !f.to.length && !f.cc.length && !f.bcc.length && !f.subject.trim() && !f.body.trim() && !files.length;
      if (empty && !draftId.current) return;
      void persist();
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, cc, bcc, subject, body, files.length, status]);

  async function discard() {
    const id = draftId.current;
    alive.current = false;
    if (id) await deleteQuiet(id);
    onClose();
  }

  function queueSend() {
    setError(null);
    if (!to.length) {
      setError("Add at least one recipient.");
      return;
    }
    setStatus("undo");
  }

  async function actuallySend() {
    const f = fields.current;
    setStatus("sending");
    const res = await sendMail({
      data: {
        mode: init.mode,
        threadId: init.threadId,
        draftId: draftId.current,
        to: f.to,
        cc: f.cc,
        bcc: f.bcc,
        subject: f.subject,
        body: f.body,
        carryIds: filesRef.current.filter((file) => file.carried).map((file) => file.id),
      },
    });
    if (!alive.current) return;
    if (!res.ok) {
      setStatus("idle");
      setError(res.error);
      return;
    }
    if (res.notice) toast(res.notice);
    else toast("Sent");
    onSent(res.threadId);
  }

  useEffect(() => {
    if (status !== "undo") return;
    const timer = window.setTimeout(() => {
      void actuallySend();
    }, 5000);
    return () => window.clearTimeout(timer);
    // Fire once when undo starts; fields are read from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function onFile(file: File) {
    if (file.size > 300 * 1024) {
      setError("Attachments stay under 300 KB.");
      return;
    }
    const id = draftId.current ?? (await persist());
    if (!id) return;
    const dataBase64 = await readFile(file);
    const res = await addAttachment({
      data: { draftId: id, filename: file.name, mime: file.type || "application/octet-stream", dataBase64 },
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFiles((list) => [...list, res.attachment]);
  }

  const title = init.mode === "forward" ? "Forward" : init.mode === "new" ? "New letter" : "Reply";
  const lockSubject = init.mode === "reply" || init.mode === "replyAll";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-end sm:justify-end sm:bg-transparent sm:p-4">
      <form
        className="flex max-h-dvh w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-sheet shadow-2xl sm:h-[34rem] sm:max-w-lg sm:rounded-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (status === "undo") {
            setStatus("idle");
            return;
          }
          queueSend();
        }}
      >
        <header className="flex h-12 shrink-0 items-center justify-between bg-ink px-4 text-lime">
          <h2 className="font-display text-base font-extrabold">{title}</h2>
          <button type="button" aria-label="Close composer" onClick={onClose} className="grid size-11 place-items-center">
            <X className="size-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AddrRow label="To" values={to} onChange={setTo} />
          <div className="flex justify-end px-3">
            <button type="button" className="min-h-9 text-xs font-semibold text-muted" onClick={() => setShowCc((v) => !v)}>
              Cc / Bcc
            </button>
          </div>
          {showCc ? (
            <>
              <AddrRow label="Cc" values={cc} onChange={setCc} />
              <AddrRow label="Bcc" values={bcc} onChange={setBcc} />
            </>
          ) : null}
          <label className="flex items-center gap-3 border-b border-line px-4">
            <span className="w-10 shrink-0 text-xs font-semibold text-muted">Subj</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              readOnly={lockSubject}
              placeholder="Subject"
              className="min-h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted read-only:text-muted"
            />
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write inside the app…"
            className="min-h-48 w-full resize-none bg-transparent px-4 py-3 text-sm leading-relaxed outline-none placeholder:text-muted"
          />
          {files.length ? (
            <ul className="flex flex-wrap gap-2 px-4 pb-3">
              {files.map((file) => (
                <li key={file.id} className="inline-flex items-center gap-2 rounded-full bg-sand px-3 py-1 text-xs">
                  <span className="max-w-40 truncate">
                    {file.filename} · {formatBytes(file.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.filename}`}
                    onClick={() => {
                      setFiles((list) => list.filter((f) => f.id !== file.id));
                      if (!file.carried) void removeAttachment({ data: { id: file.id } });
                    }}
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <footer className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2">
          <button
            type="submit"
            disabled={status === "sending"}
            className="min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-lime disabled:opacity-60"
          >
            {status === "sending" ? "Sending…" : status === "undo" ? "Undo send" : "Send"}
          </button>
          <button type="button" onClick={() => void discard()} className="min-h-11 px-2 text-sm text-muted hover:text-ink">
            Discard
          </button>
          <label className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-sand">
            <Paperclip className="size-4" />
            <span className="sr-only">Attach a file</span>
            <input
              type="file"
              accept={ACCEPT}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void onFile(file);
              }}
            />
          </label>
          <span className="min-w-0 flex-1 truncate text-xs text-muted">
            {error ??
              (status === "undo"
                ? "Sending in 5 seconds"
                : status === "saving"
                  ? "Saving draft…"
                  : status === "saved"
                    ? "Draft saved"
                    : "you, @socializor.xyz, or any email")}
          </span>
        </footer>
      </form>
    </div>
  );
}

function AddrRow({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  const [text, setText] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const q = text.trim();
    if (!focused) {
      setPeople([]);
      return;
    }
    const timer = window.setTimeout(() => {
      const run = q
        ? searchPeople({ data: { q } })
        : listPeople({ data: { q: "" } }).then((rows) => rows.slice(0, 6));
      void run.then(setPeople).catch(() => setPeople([]));
    }, q ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [text, focused]);

  function commit(raw: string) {
    const parsed = parseRoute(raw);
    if (!parsed.ok) {
      setHint(addressError(parsed.reason));
      return;
    }
    setHint(null);
    if (!values.includes(parsed.address)) onChange([...values, parsed.address]);
    setText("");
    setPeople([]);
  }

  const shown = people.filter((person) => !values.includes(person.address));

  return (
    <div className="relative border-b border-line px-4 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-10 shrink-0 text-xs font-semibold text-muted">{label}</span>
        {values.map((address) => (
          <span key={address} className="inline-flex max-w-full items-center gap-1 rounded-full bg-sand py-1 pr-1 pl-2.5 text-xs">
            <span className="truncate">{displayAddress(address)}</span>
            <button
              type="button"
              aria-label={`Remove ${address}`}
              className="grid size-6 place-items-center"
              onClick={() => onChange(values.filter((v) => v !== address))}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => {
            setHint(null);
            setText(e.target.value);
          }}
          onFocus={() => setFocused(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "," || e.key === "Tab") {
              if (!text.trim() && e.key === "Tab") return;
              e.preventDefault();
              const pick = shown[0];
              if (pick && text.trim()) commit(pick.address);
              else if (text.trim()) commit(text);
            } else if (e.key === "Backspace" && !text && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={() => {
            setFocused(false);
            if (text.trim()) commit(text);
          }}
          placeholder={values.length ? "" : "name@socializor.xyz or name@gmail.com"}
          className="min-h-10 min-w-32 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </div>
      {hint ? <p className="pt-1 text-xs text-muted">{hint}</p> : null}
      {shown.length ? (
        <ul className="absolute right-3 left-14 z-10 mt-1 overflow-hidden rounded-xl border border-line bg-sheet shadow-lg">
          {shown.map((person) => (
            <li key={person.userId}>
              <button
                type="button"
                className="flex min-h-11 w-full flex-col items-start justify-center px-3 text-left hover:bg-sand"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(person.address)}
              >
                <span className="text-sm font-semibold">{person.name}</span>
                <span className="text-xs text-muted">{person.address}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

async function deleteQuiet(id: string) {
  const { deleteDraft } = await import("@/lib/mail/server");
  await deleteDraft({ data: { id } }).catch(() => undefined);
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? "");
      const idx = raw.indexOf(",");
      resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
    };
    reader.onerror = () => reject(new Error("Couldn't read that file"));
    reader.readAsDataURL(file);
  });
}
