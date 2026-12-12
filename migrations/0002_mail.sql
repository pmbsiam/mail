-- Socializor Mail: in-app mailboxes, threads, and drafts.
-- user_id is Better Auth's text id. The system row sends the welcome letter.

create table if not exists mailboxes (
  user_id text primary key,
  local_part text not null unique,
  display_name text not null,
  signature text not null default '',
  created_at timestamptz not null default now()
);

insert into mailboxes (user_id, local_part, display_name, signature)
values ('system', 'hello', 'Socializor Mail', '')
on conflict (user_id) do nothing;

create table if not exists threads (
  id text primary key,
  subject text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id text primary key,
  thread_id text not null references threads (id) on delete cascade,
  sender_user_id text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists messages_thread_idx on messages (thread_id, created_at);

create table if not exists message_recipients (
  id text primary key,
  message_id text not null references messages (id) on delete cascade,
  user_id text not null,
  kind text not null check (kind in ('to', 'cc', 'bcc'))
);

create index if not exists message_recipients_message_idx on message_recipients (message_id);
create index if not exists message_recipients_user_idx on message_recipients (user_id);

create table if not exists mailbox_threads (
  user_id text not null,
  thread_id text not null references threads (id) on delete cascade,
  unread boolean not null default true,
  starred boolean not null default false,
  important boolean not null default false,
  box text not null default 'inbox' check (box in ('inbox', 'sent', 'archive', 'trash', 'spam', 'snoozed')),
  snooze_until timestamptz,
  last_message_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);

create index if not exists mailbox_threads_user_box_idx on mailbox_threads (user_id, box, last_message_at desc);

create table if not exists labels (
  id text primary key,
  user_id text not null,
  name text not null,
  color text not null default 'lime' check (color in ('lime', 'ink', 'sand')),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists labels_user_idx on labels (user_id);

create table if not exists drafts (
  id text primary key,
  user_id text not null,
  thread_id text references threads (id) on delete set null,
  to_json text not null default '[]',
  cc_json text not null default '[]',
  bcc_json text not null default '[]',
  subject text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists drafts_user_idx on drafts (user_id, updated_at desc);

create table if not exists thread_labels (
  user_id text not null,
  thread_id text not null references threads (id) on delete cascade,
  label_id text not null references labels (id) on delete cascade,
  primary key (user_id, thread_id, label_id)
);

create table if not exists attachments (
  id text primary key,
  message_id text references messages (id) on delete cascade,
  draft_id text references drafts (id) on delete cascade,
  owner_user_id text not null,
  filename text not null,
  mime text not null,
  size_bytes integer not null,
  data_base64 text not null,
  created_at timestamptz not null default now()
);

create index if not exists attachments_message_idx on attachments (message_id);
create index if not exists attachments_draft_idx on attachments (draft_id);
