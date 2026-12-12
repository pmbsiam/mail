export type FolderId =
  | "inbox"
  | "starred"
  | "snoozed"
  | "sent"
  | "drafts"
  | "archive"
  | "spam"
  | "muted"
  | "trash"
  | "all";

export type LabelColor = "lime" | "ink" | "sand";

export type Mailbox = {
  localPart: string;
  displayName: string;
  signature: string;
  address: string;
  awayOn: boolean;
  awayBody: string;
};

export type Person = {
  userId: string;
  name: string;
  localPart: string;
  address: string;
};

export type DirectoryPerson = Person & {
  saved: boolean;
  blocked: boolean;
};

export type AttachmentMeta = {
  id: string;
  filename: string;
  mime: string;
  sizeBytes: number;
};

export type Label = {
  id: string;
  name: string;
  color: LabelColor;
};

export type NavData = {
  inboxUnread: number;
  drafts: number;
  spamUnread: number;
  labels: Label[];
  blockedIds: string[];
};

export type ThreadRow = {
  id: string;
  subject: string;
  snippet: string;
  unread: boolean;
  starred: boolean;
  important: boolean;
  lastMessageAt: string;
  senderUserId: string;
  senderName: string;
  senderLocal: string;
  toName: string | null;
  messageCount: number;
  hasAttachment: boolean;
  labelIds: string[];
};

export type MailMessage = {
  id: string;
  sender: Person;
  body: string;
  createdAt: string;
  to: Person[];
  cc: Person[];
  bcc: Person[];
  attachments: AttachmentMeta[];
};

export type ThreadDetail = {
  id: string;
  subject: string;
  unread: boolean;
  starred: boolean;
  important: boolean;
  box: string;
  labelIds: string[];
  muted: boolean;
  messages: MailMessage[];
};

export type DraftSummary = {
  id: string;
  subject: string;
  snippet: string;
  to: string[];
  updatedAt: string;
  threadId: string | null;
};

export type DraftFull = DraftSummary & {
  cc: string[];
  bcc: string[];
  body: string;
  attachments: AttachmentMeta[];
};

export type Pulse = { rev: string; unread: number };

export type RouteStatus = {
  domain: string;
  host: string;
  self: true;
  internal: true;
  outbound: boolean;
  inbound: boolean;
};

export type MailResult<T> = ({ ok: true } & T) | { ok: false; error: string };

export type ComposeMode = "new" | "reply" | "replyAll" | "forward";

export type ComposeInit = {
  key: string;
  mode: ComposeMode;
  draftId: string | null;
  threadId: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  body: string;
  attachments: AttachmentMeta[];
};
