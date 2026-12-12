-- Contacts, blocks, mute, and away notes. Applied once; keep statements idempotent.

alter table mailboxes add column if not exists away_on boolean not null default false;
alter table mailboxes add column if not exists away_body text not null default '';

alter table mailbox_threads add column if not exists muted boolean not null default false;

create table if not exists contacts (
  user_id text not null,
  contact_user_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, contact_user_id)
);

create index if not exists contacts_user_idx on contacts (user_id);

create table if not exists blocks (
  user_id text not null,
  blocked_user_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_user_id)
);

create index if not exists blocks_user_idx on blocks (user_id);
