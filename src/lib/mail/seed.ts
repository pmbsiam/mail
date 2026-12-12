import { formatFull } from "@/lib/mail/format";
import type { AttachmentMeta, ComposeInit, MailMessage, ThreadDetail } from "@/lib/mail/types";

function quote(body: string): string {
  return body
    .slice(0, 8000)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

function withSignature(signature: string, rest: string): string {
  const sig = signature.trim();
  if (!sig) return rest;
  return `\n\n--\n${sig}${rest}`;
}

export function seedNew(signature: string): ComposeInit {
  return {
    key: `new-${crypto.randomUUID()}`,
    mode: "new",
    draftId: null,
    threadId: null,
    to: [],
    cc: [],
    bcc: [],
    subject: "",
    body: signature.trim() ? `\n\n--\n${signature.trim()}` : "",
    attachments: [],
  };
}

export function seedNote(local: string, signature: string): ComposeInit {
  return {
    ...seedNew(signature),
    key: `note-${crypto.randomUUID()}`,
    to: [local],
    subject: "Note to self",
  };
}
export function seedFromDraft(draft: {
  id: string;
  threadId: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  attachments: AttachmentMeta[];
}): ComposeInit {
  return {
    key: `draft-${draft.id}`,
    mode: draft.threadId ? "reply" : "new",
    draftId: draft.id,
    threadId: draft.threadId,
    to: draft.to,
    cc: draft.cc,
    bcc: draft.bcc,
    subject: draft.subject,
    body: draft.body,
    attachments: draft.attachments,
  };
}

export function seedFromThread(
  thread: ThreadDetail,
  mode: "reply" | "replyAll" | "forward",
  me: string,
  signature: string,
): ComposeInit {
  const message: MailMessage | undefined = thread.messages[thread.messages.length - 1];
  const subject = thread.subject.trim();
  if (!message) {
    return seedNew(signature);
  }
  if (mode === "forward") {
    const header = [
      "",
      "---------- Forwarded message ----------",
      `From: ${message.sender.name} <${message.sender.address}>`,
      `Date: ${formatFull(message.createdAt)}`,
      `Subject: ${subject || "(no subject)"}`,
      `To: ${message.to.map((p) => p.address).join(", ") || "—"}`,
      "",
      message.body,
    ].join("\n");
    return {
      key: `fwd-${thread.id}-${crypto.randomUUID()}`,
      mode: "forward",
      draftId: null,
      threadId: null,
      to: [],
      cc: [],
      bcc: [],
      subject: subject.toLowerCase().startsWith("fwd:") ? subject : `Fwd: ${subject || "(no subject)"}`,
      body: withSignature(signature, `\n${header}`),
      attachments: message.attachments.slice(0, 3),
    };
  }

  const others = (people: { userId: string; address: string }[]) =>
    people.filter((p) => p.userId !== me && p.address).map((p) => p.address);

  const senderAddress = message.sender.userId === me ? null : message.sender.address;
  let to: string[] = [];
  let cc: string[] = [];
  if (mode === "reply") {
    to = senderAddress ? [senderAddress] : others(message.to).slice(0, 1);
  } else {
    const pool = [
      ...(senderAddress ? [senderAddress] : []),
      ...others(message.to),
      ...others(message.cc),
    ];
    const seen = new Set<string>();
    const unique = pool.filter((address) => {
      if (!address || seen.has(address)) return false;
      seen.add(address);
      return true;
    });
    to = unique.slice(0, 1);
    cc = unique.slice(1);
  }

  const quoted = `\n\nOn ${formatFull(message.createdAt)}, ${message.sender.name} wrote:\n${quote(message.body)}`;
  return {
    key: `${mode}-${thread.id}-${message.id}`,
    mode,
    draftId: null,
    threadId: thread.id,
    to,
    cc,
    bcc: [],
    subject,
    body: withSignature(signature, quoted),
    attachments: [],
  };
}
