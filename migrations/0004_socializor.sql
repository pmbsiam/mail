-- Socializor Mail: outside recipients, inbound sender fields, desk rename.

alter table messages add column if not exists sender_address text not null default '';
alter table messages add column if not exists sender_name text not null default '';

create table if not exists external_recipients (
  id text primary key,
  message_id text not null references messages (id) on delete cascade,
  address text not null,
  kind text not null check (kind in ('to', 'cc', 'bcc')),
  status text not null default 'queued',
  error text not null default ''
);

create index if not exists external_recipients_message_idx on external_recipients (message_id);

update mailboxes
set local_part = 'hello', display_name = 'Socializor Mail'
where user_id = 'system'
  and local_part = 'genz'
  and not exists (
    select 1 from mailboxes other
    where other.local_part = 'hello' and other.user_id <> 'system'
  );

update mailboxes
set display_name = 'Socializor Mail'
where user_id = 'system'
  and display_name in ('GEN Z MAIL', 'genz');

update messages
set sender_name = 'Socializor Mail',
    sender_address = case
      when sender_address = '' then 'hello@socializor.xyz'
      else replace(sender_address, 'genzmail.com', 'socializor.xyz')
    end,
    body = replace(replace(body, '@genzmail.com', '@socializor.xyz'), 'GEN Z MAIL', 'Socializor Mail')
where sender_user_id = 'system'
  and (
    body like '%genzmail%'
    or body like '%GEN Z%'
    or sender_address = ''
    or sender_address like '%genzmail.com'
  );
