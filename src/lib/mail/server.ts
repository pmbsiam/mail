import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  addressError,
  APP_HOST,
  cleanDisplayName,
  cleanText,
  formatAddress,
  MAIL_DOMAIN,
  parseAddress,
  parseRoute,
  type AddressReason,
  type RouteAddress,
} from "@/lib/mail/address";
import type {
  AttachmentMeta,
  DraftFull,
  DraftSummary,
  DirectoryPerson,
  FolderId,
  Label,
  LabelColor,
  Mailbox,
  MailMessage,
  MailResult,
  NavData,
  Person,
  Pulse,
  RouteStatus,
  ThreadDetail,
  ThreadRow,
} from "@/lib/mail/types";

const FOLDERS = new Set<FolderId>([
  "inbox",
  "starred",
  "snoozed",
  "sent",
  "drafts",
  "archive",
  "spam",
  "muted",
  "trash",
  "all",
]);

const MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
]);

const MAX_FILE = 300 * 1024;
const MAX_FILES = 3;
const COLORS: LabelColor[] = ["lime", "ink", "sand"];

const WELCOME_SUBJECT = "You're in.";
const WELCOME_BODY = `Welcome to Socializor Mail.

Your address is on socializor.xyz. Three routes work from this inbox:

1. Write yourself — a note to self lands right here.
2. Write anyone else @socializor.xyz — it stays in the app and shows up live.
3. Write a Gmail or any other address — it goes out. When someone writes your @socializor.xyz address, it comes back into this inbox.

The app is at mail.socializor.xyz. The desk is hello@socializor.xyz.

— Socializor Mail`;

const DESK_REPLY = `Got it. Socializor Mail received this.

Write yourself, another @socializor.xyz address, or any outside inbox. New mail lands live.

— Socializor Mail`;

function nid(): string {
  return crypto.randomUUID();
}

function flag(v: unknown): boolean {
  return v === true || v === "t" || v === "true" || v === 1;
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
    return v;
  }
  return new Date(0).toISOString();
}

function snip(body: string): string {
  const s = body.replace(/\s+/g, " ").trim();
  return s.slice(0, 160);
}

function jsonList(raw: string): string[] {
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is string => typeof x === "string");
  } catch {
    return [];
  }
}

function asRecord(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object") throw new Error("Bad request");
  return v as Record<string, unknown>;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function strList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string").slice(0, 30);
}

type BoxRow = {
  user_id: string;
  local_part: string;
  display_name: string;
  signature: string;
  away_on: unknown;
  away_body: string | null;
};

function toMailbox(row: BoxRow): Mailbox {
  return {
    localPart: row.local_part,
    displayName: row.display_name,
    signature: row.signature,
    address: formatAddress(row.local_part),
    awayOn: flag(row.away_on),
    awayBody: row.away_body ?? "",
  };
}

function toPerson(row: {
  user_id: string;
  display_name: string;
  local_part: string;
}): Person {
  return {
    userId: row.user_id,
    name: row.display_name,
    localPart: row.local_part,
    address: formatAddress(row.local_part),
  };
}

function outsidePerson(address: string, name?: string): Person {
  const local = address.split("@")[0] || address;
  return {
    userId: `ext:${address}`,
    name: name?.trim() || address,
    localPart: local,
    address,
  };
}

function personOf(row: {
  user_id: string;
  display_name: string | null;
  local_part: string | null;
}): Person | null {
  if (!row.local_part) return null;
  return toPerson({
    user_id: row.user_id,
    display_name: row.display_name || row.local_part,
    local_part: row.local_part,
  });
}

async function wake(sql: Sql, userId: string) {
  await sql`
    update mailbox_threads
    set box = 'inbox', unread = true, snooze_until = null, updated_at = now()
    where user_id = ${userId}
      and box = 'snoozed'
      and snooze_until is not null
      and snooze_until <= now()
  `;
}

async function loadBox(sql: Sql, userId: string): Promise<BoxRow | null> {
  const rows = await sql<BoxRow>`
    select user_id, local_part, display_name, signature, away_on, away_body
    from mailboxes
    where user_id = ${userId}
  `;
  return rows[0] ?? null;
}

function fail(reason: AddressReason | string): { ok: false; error: string } {
  if (reason === "empty" || reason === "external" || reason === "invalid" || reason === "reserved") {
    return { ok: false, error: addressError(reason) };
  }
  return { ok: false, error: reason };
}

type Target = Extract<RouteAddress, { ok: true }>;

function parseTargets(list: string[]): { ok: true; targets: Target[] } | { ok: false; error: string } {
  const targets: Target[] = [];
  for (const raw of list) {
    const parsed = parseRoute(raw);
    if (!parsed.ok) return fail(parsed.reason);
    if (targets.some((item) => item.address === parsed.address)) continue;
    targets.push(parsed);
  }
  return { ok: true, targets };
}

function dedupeTargets(to: Target[], cc: Target[], bcc: Target[]) {
  const seen = new Set<string>();
  const take = (list: Target[]) =>
    list.filter((item) => {
      if (seen.has(item.address)) return false;
      seen.add(item.address);
      return true;
    });
  return { to: take(to), cc: take(cc), bcc: take(bcc) };
}

export const getSessionMail = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Mailbox | null> => {
    const sql = await getSql();
    const row = await loadBox(sql, context.userId);
    return row ? toMailbox(row) : null;
  });

export const checkHandle = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const local = str(asRecord(input).localPart);
    return { localPart: local };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ available: boolean; reason: string | null }> => {
    const parsed = parseAddress(data.localPart);
    if (!parsed.ok) return { available: false, reason: addressError(parsed.reason) };
    const sql = await getSql();
    const rows = await sql<{ user_id: string }>`
      select user_id from mailboxes where local_part = ${parsed.local} limit 1
    `;
    if (rows[0] && rows[0].user_id !== context.userId) {
      return { available: false, reason: "That name is already taken." };
    }
    return { available: true, reason: null };
  });

export const claimMailbox = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return { localPart: str(rec.localPart), displayName: str(rec.displayName) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ mailbox: Mailbox }>> => {
    const parsed = parseAddress(data.localPart);
    if (!parsed.ok) return fail(parsed.reason);
    const display = cleanDisplayName(data.displayName);
    if (!display) return fail("Use a display name, up to 40 characters.");
    const sql = await getSql();
    const existing = await loadBox(sql, context.userId);
    if (existing) return { ok: true, mailbox: toMailbox(existing) };
    const taken = await sql<{ user_id: string }>`
      select user_id from mailboxes where local_part = ${parsed.local} limit 1
    `;
    if (taken.length) return fail("That name is already taken.");
    try {
      await sql`
        insert into mailboxes (user_id, local_part, display_name, signature)
        values (${context.userId}, ${parsed.local}, ${display}, '')
      `;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/unique|duplicate/i.test(msg)) return fail("That name is already taken.");
      throw err;
    }

    const threadId = nid();
    const messageId = nid();
    await sql`
      insert into threads (id, subject) values (${threadId}, ${WELCOME_SUBJECT})
    `;
    const desk = await sql<{ local_part: string; display_name: string }>`
      select local_part, display_name from mailboxes where user_id = 'system' limit 1
    `;
    const deskAddress = formatAddress(desk[0]?.local_part || "hello");
    const deskName = desk[0]?.display_name || "Socializor Mail";
    await sql`
      insert into messages (id, thread_id, sender_user_id, body, sender_address, sender_name)
      values (${messageId}, ${threadId}, 'system', ${WELCOME_BODY}, ${deskAddress}, ${deskName})
    `;
    await sql`
      insert into message_recipients (id, message_id, user_id, kind)
      values (${nid()}, ${messageId}, ${context.userId}, 'to')
    `;
    await sql`
      insert into mailbox_threads (
        user_id, thread_id, unread, starred, important, box, last_message_at, updated_at
      ) values (
        ${context.userId}, ${threadId}, true, false, true, 'inbox', now(), now()
      )
    `;
    const row = await loadBox(sql, context.userId);
    if (!row) return fail("Couldn't create that mailbox.");
    return { ok: true, mailbox: toMailbox(row) };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return { displayName: str(rec.displayName), signature: str(rec.signature), awayOn: rec.awayOn === true, awayBody: str(rec.awayBody) };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ mailbox: Mailbox }>> => {
    const display = cleanDisplayName(data.displayName);
    if (!display) return fail("Use a display name, up to 40 characters.");
    const signature = cleanText(data.signature, 500);
    const awayBody = cleanText(data.awayBody, 500);
    if (data.awayOn && !awayBody.trim()) return fail("Write an away note, or turn it off.");
    const sql = await getSql();
    const rows = await sql<BoxRow>`
      update mailboxes
      set display_name = ${display}, signature = ${signature}, away_on = ${data.awayOn}, away_body = ${awayBody}
      where user_id = ${context.userId}
      returning user_id, local_part, display_name, signature, away_on, away_body
    `;
    if (!rows[0]) return fail("Claim your @socializor.xyz address first.");
    return { ok: true, mailbox: toMailbox(rows[0]) };
  });

export const pulse = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Pulse> => {
    const sql = await getSql();
    await wake(sql, context.userId);
    const rows = await sql<{ mt: string | null; dr: string | null; msg: string | null; unread: unknown }>`
      select
        (select max(updated_at)::text from mailbox_threads where user_id = ${context.userId}) as mt,
        (select max(updated_at)::text from drafts where user_id = ${context.userId}) as dr,
        (
          select max(m.created_at)::text
          from messages m
          where m.sender_user_id = ${context.userId}
             or exists (
               select 1 from message_recipients r
               where r.message_id = m.id and r.user_id = ${context.userId}
             )
        ) as msg,
        coalesce((
          select sum(case when box = 'inbox' and unread then 1 else 0 end)::int
          from mailbox_threads
          where user_id = ${context.userId}
        ), 0) as unread
    `;
    const row = rows[0];
    return {
      rev: `${row?.mt ?? ""}|${row?.dr ?? ""}|${row?.msg ?? ""}`,
      unread: num(row?.unread),
    };
  });

export const getNav = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NavData> => {
    const sql = await getSql();
    await wake(sql, context.userId);
    const counts = await sql<{ inbox_unread: unknown; spam_unread: unknown; drafts: unknown }>`
      select
        coalesce((
          select sum(case when box = 'inbox' and unread then 1 else 0 end)::int
          from mailbox_threads where user_id = ${context.userId}
        ), 0) as inbox_unread,
        coalesce((
          select sum(case when box = 'spam' and unread then 1 else 0 end)::int
          from mailbox_threads where user_id = ${context.userId}
        ), 0) as spam_unread,
        coalesce((select count(*)::int from drafts where user_id = ${context.userId}), 0) as drafts
    `;
    const labels = await sql<{ id: string; name: string; color: string }>`
      select id, name, color from labels
      where user_id = ${context.userId}
      order by name asc
    `;
    const blocks = await sql<{ blocked_user_id: string }>`
      select blocked_user_id from blocks where user_id = ${context.userId}
    `;
    return {
      inboxUnread: num(counts[0]?.inbox_unread),
      spamUnread: num(counts[0]?.spam_unread),
      drafts: num(counts[0]?.drafts),
      labels: labels.map((l) => ({
        id: l.id,
        name: l.name,
        color: (COLORS.includes(l.color as LabelColor) ? l.color : "lime") as LabelColor,
      })),
      blockedIds: blocks.map((row) => row.blocked_user_id),
    };
  });

export const searchPeople = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ q: str(asRecord(input).q).slice(0, 60) }))
  .middleware([authMiddleware])
  .handler(async ({ data }): Promise<Person[]> => {
    const q = data.q.trim().toLowerCase().replace(/[%_\\]/g, "");
    if (q.length < 1) return [];
    const sql = await getSql();
    const pat = `%${q}%`;
    const rows = await sql<{ user_id: string; display_name: string; local_part: string }>`
      select user_id, display_name, local_part
      from mailboxes
      where local_part ilike ${pat} or display_name ilike ${pat}
      order by local_part asc
      limit 8
    `;
    return rows.map(toPerson);
  });

export const listThreads = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    const folder = str(rec.folder) as FolderId;
    if (!FOLDERS.has(folder)) throw new Error("Bad request");
    return {
      folder,
      labelId: str(rec.labelId) || null,
      query: str(rec.query).slice(0, 80),
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<ThreadRow[]> => {
    if (data.folder === "drafts") return [];
    const sql = await getSql();
    const uid = context.userId;
    await wake(sql, uid);
    const where = ["mt.user_id = $1"];
    const params: unknown[] = [uid];
    const add = (clause: string, ...vals: unknown[]) => {
      let next = clause;
      for (const val of vals) {
        params.push(val);
        next = next.replace("$#", `$${params.length}`);
      }
      where.push(next);
    };
    if (data.labelId) {
      add(
        `mt.box <> 'trash' and exists (
          select 1 from thread_labels tl
          where tl.user_id = mt.user_id and tl.thread_id = mt.thread_id and tl.label_id = $#
        )`,
        data.labelId,
      );
    } else if (data.folder === "inbox") where.push("mt.box = 'inbox' and mt.muted = false");
    else if (data.folder === "starred") where.push("mt.starred = true and mt.box <> 'trash'");
    else if (data.folder === "snoozed") where.push("mt.box = 'snoozed'");
    else if (data.folder === "archive") where.push("mt.box = 'archive'");
    else if (data.folder === "spam") where.push("mt.box = 'spam'");
    else if (data.folder === "muted") where.push("mt.muted = true and mt.box <> 'trash'");
    else if (data.folder === "trash") where.push("mt.box = 'trash'");
    else if (data.folder === "sent") {
      where.push(
        `mt.box not in ('trash', 'spam') and exists (
          select 1 from messages m where m.thread_id = mt.thread_id and m.sender_user_id = $1
        )`,
      );
    } else if (data.folder === "all") where.push("mt.box not in ('trash', 'spam')");

    const q = data.query.trim().toLowerCase().replace(/[%_\\]/g, "");
    if (q) {
      add(
        `(
          t.subject ilike $#
          or exists (
            select 1 from messages m
            where m.thread_id = t.id
              and m.body ilike $#
              and (
                m.sender_user_id = $1
                or exists (
                  select 1 from message_recipients r
                  where r.message_id = m.id and r.user_id = $1
                )
              )
          )
          or exists (
            select 1 from messages m
            left join mailboxes mb on mb.user_id = m.sender_user_id
            where m.thread_id = t.id
              and (
                mb.display_name ilike $#
                or mb.local_part ilike $#
                or m.sender_address ilike $#
                or m.sender_name ilike $#
              )
          )
          or exists (
            select 1 from external_recipients e
            join messages m on m.id = e.message_id
            where m.thread_id = t.id and e.address ilike $#
          )
        )`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
      );
    }

    const text = `
      select
        t.id,
        t.subject,
        mt.unread,
        mt.starred,
        mt.important,
        mt.last_message_at,
        lm.body_head,
        lm.sender_user_id,
        coalesce(nullif(sb.display_name, ''), nullif(lm.sender_name, ''), nullif(lm.sender_address, ''), 'Outside') as sender_name,
        coalesce(nullif(sb.local_part, ''), split_part(coalesce(lm.sender_address, ''), '@', 1)) as sender_local,
        coalesce(
          (
            select mb.display_name
            from messages m
            join message_recipients r on r.message_id = m.id and r.kind = 'to'
            join mailboxes mb on mb.user_id = r.user_id
            where m.thread_id = t.id and m.sender_user_id = $1
            order by m.created_at desc
            limit 1
          ),
          (
            select e.address
            from messages m
            join external_recipients e on e.message_id = m.id and e.kind = 'to'
            where m.thread_id = t.id and m.sender_user_id = $1
            order by m.created_at desc
            limit 1
          )
        ) as to_name,
        (
          select count(*)::int from messages m
          where m.thread_id = t.id
            and (
              m.sender_user_id = $1
              or exists (
                select 1 from message_recipients r
                where r.message_id = m.id and r.user_id = $1
              )
            )
        ) as message_count,
        exists (
          select 1 from attachments a
          join messages m on m.id = a.message_id
          where m.thread_id = t.id
        ) as has_attachment
      from mailbox_threads mt
      join threads t on t.id = mt.thread_id
      left join lateral (
        select left(m.body, 400) as body_head, m.sender_user_id, m.sender_name, m.sender_address
        from messages m
        where m.thread_id = mt.thread_id
          and (
            m.sender_user_id = $1
            or exists (
              select 1 from message_recipients r
              where r.message_id = m.id and r.user_id = $1
            )
          )
        order by m.created_at desc
        limit 1
      ) lm on true
      left join mailboxes sb on sb.user_id = lm.sender_user_id
      where ${where.join(" and ")}
      order by mt.last_message_at desc
      limit 80
    `;
    const rows = await sql.query<{
      id: string;
      subject: string;
      unread: unknown;
      starred: unknown;
      important: unknown;
      last_message_at: unknown;
      body_head: string | null;
      sender_user_id: string | null;
      sender_name: string | null;
      sender_local: string | null;
      to_name: string | null;
      message_count: unknown;
      has_attachment: unknown;
    }>(text, params);

    const labelRows = await sql<{ thread_id: string; label_id: string }>`
      select thread_id, label_id from thread_labels where user_id = ${uid}
    `;
    const byThread = new Map<string, string[]>();
    for (const row of labelRows) {
      const list = byThread.get(row.thread_id) ?? [];
      list.push(row.label_id);
      byThread.set(row.thread_id, list);
    }

    return rows.map((row) => ({
      id: row.id,
      subject: row.subject ?? "",
      snippet: snip(row.body_head ?? ""),
      unread: flag(row.unread),
      starred: flag(row.starred),
      important: flag(row.important),
      lastMessageAt: iso(row.last_message_at),
      senderUserId: row.sender_user_id ?? "",
      senderName: row.sender_name ?? "Unknown",
      senderLocal: row.sender_local ?? "",
      toName: row.to_name,
      messageCount: num(row.message_count),
      hasAttachment: flag(row.has_attachment),
      labelIds: byThread.get(row.id) ?? [],
    }));
  });

export const getThread = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const threadId = str(asRecord(input).threadId);
    if (!threadId) throw new Error("Bad request");
    return { threadId };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<ThreadDetail | null> => {
    const sql = await getSql();
    const uid = context.userId;
    const state = await sql<{
      unread: unknown;
      starred: unknown;
      important: unknown;
      muted: unknown;
      box: string;
      subject: string;
    }>`
      select mt.unread, mt.starred, mt.important, mt.muted, mt.box, t.subject
      from mailbox_threads mt
      join threads t on t.id = mt.thread_id
      where mt.user_id = ${uid} and mt.thread_id = ${data.threadId}
      limit 1
    `;
    if (!state[0]) return null;
    if (flag(state[0].unread)) {
      await sql`
        update mailbox_threads
        set unread = false, updated_at = now()
        where user_id = ${uid} and thread_id = ${data.threadId} and unread = true
      `;
    }
    const messages = await sql<{
      id: string;
      sender_user_id: string;
      body: string;
      created_at: unknown;
      display_name: string | null;
      local_part: string | null;
      sender_address: string | null;
      sender_name: string | null;
    }>`
      select m.id, m.sender_user_id, m.body, m.created_at,
        mb.display_name, mb.local_part, m.sender_address, m.sender_name
      from messages m
      left join mailboxes mb on mb.user_id = m.sender_user_id
      where m.thread_id = ${data.threadId}
        and (
          m.sender_user_id = ${uid}
          or exists (
            select 1 from message_recipients r
            where r.message_id = m.id and r.user_id = ${uid}
          )
        )
      order by m.created_at asc
    `;
    const recRows = await sql<{
      message_id: string;
      kind: string;
      user_id: string;
      display_name: string | null;
      local_part: string | null;
    }>`
      select r.message_id, r.kind, r.user_id, mb.display_name, mb.local_part
      from message_recipients r
      join messages m on m.id = r.message_id
      left join mailboxes mb on mb.user_id = r.user_id
      where m.thread_id = ${data.threadId}
    `;
    const outsideRows = await sql<{ message_id: string; kind: string; address: string }>`
      select e.message_id, e.kind, e.address
      from external_recipients e
      join messages m on m.id = e.message_id
      where m.thread_id = ${data.threadId}
    `;
    const files = await sql<{
      id: string;
      message_id: string;
      filename: string;
      mime: string;
      size_bytes: unknown;
    }>`
      select a.id, a.message_id, a.filename, a.mime, a.size_bytes
      from attachments a
      join messages m on m.id = a.message_id
      where m.thread_id = ${data.threadId}
    `;
    const labelRows = await sql<{ label_id: string }>`
      select label_id from thread_labels
      where user_id = ${uid} and thread_id = ${data.threadId}
    `;
    const byMessage = new Map<string, typeof recRows>();
    for (const row of recRows) {
      const list = byMessage.get(row.message_id) ?? [];
      list.push(row);
      byMessage.set(row.message_id, list);
    }
    const outsideBy = new Map<string, { kind: string; address: string }[]>();
    for (const row of outsideRows) {
      const list = outsideBy.get(row.message_id) ?? [];
      list.push(row);
      outsideBy.set(row.message_id, list);
    }
    const filesBy = new Map<string, AttachmentMeta[]>();
    for (const file of files) {
      const list = filesBy.get(file.message_id) ?? [];
      list.push({
        id: file.id,
        filename: file.filename,
        mime: file.mime,
        sizeBytes: num(file.size_bytes),
      });
      filesBy.set(file.message_id, list);
    }
    const visible: MailMessage[] = messages.map((m) => {
      const recs = byMessage.get(m.id) ?? [];
      const outs = outsideBy.get(m.id) ?? [];
      const bucket = (kind: string) => {
        const inside = recs
          .filter((r) => r.kind === kind)
          .filter((r) => kind !== "bcc" || m.sender_user_id === uid || r.user_id === uid)
          .map((r) => personOf(r))
          .filter((person): person is Person => Boolean(person));
        const outside = outs
          .filter((r) => r.kind === kind)
          .filter((_r) => kind !== "bcc" || m.sender_user_id === uid)
          .map((r) => outsidePerson(r.address));
        return [...inside, ...outside];
      };
      const address = (m.sender_address || "").trim();
      const sender = m.local_part
        ? toPerson({
            user_id: m.sender_user_id,
            display_name: m.display_name || m.sender_name || m.local_part,
            local_part: m.local_part,
          })
        : address.includes("@")
          ? outsidePerson(address, m.sender_name || address)
          : {
              userId: m.sender_user_id || "outside",
              name: (m.sender_name || "").trim() || "Outside",
              localPart: "",
              address,
            };
      return {
        id: m.id,
        sender,
        body: m.body,
        createdAt: iso(m.created_at),
        to: bucket("to"),
        cc: bucket("cc"),
        bcc: bucket("bcc"),
        attachments: filesBy.get(m.id) ?? [],
      };
    });
    return {
      id: data.threadId,
      subject: state[0].subject ?? "",
      unread: false,
      starred: flag(state[0].starred),
      important: flag(state[0].important),
      box: state[0].box,
      labelIds: labelRows.map((l) => l.label_id),
      muted: flag(state[0].muted),
      messages: visible,
    };
  });

async function draftOwned(sql: Sql, userId: string, draftId: string) {
  const rows = await sql<{ id: string }>`
    select id from drafts where id = ${draftId} and user_id = ${userId} limit 1
  `;
  return Boolean(rows[0]);
}

function mapDraftSummary(row: {
  id: string;
  subject: string;
  body: string;
  to_json: string;
  updated_at: unknown;
  thread_id: string | null;
}): DraftSummary {
  return {
    id: row.id,
    subject: row.subject ?? "",
    snippet: snip(row.body ?? ""),
    to: jsonList(row.to_json),
    updatedAt: iso(row.updated_at),
    threadId: row.thread_id,
  };
}

export const listDrafts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<DraftSummary[]> => {
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      subject: string;
      body: string;
      to_json: string;
      updated_at: unknown;
      thread_id: string | null;
    }>`
      select id, subject, body, to_json, updated_at, thread_id
      from drafts
      where user_id = ${context.userId}
      order by updated_at desc
      limit 80
    `;
    return rows.map(mapDraftSummary);
  });

export const getDraft = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = str(asRecord(input).id);
    if (!id) throw new Error("Bad request");
    return { id };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<DraftFull | null> => {
    const sql = await getSql();
    const rows = await sql<{
      id: string;
      subject: string;
      body: string;
      to_json: string;
      cc_json: string;
      bcc_json: string;
      updated_at: unknown;
      thread_id: string | null;
    }>`
      select id, subject, body, to_json, cc_json, bcc_json, updated_at, thread_id
      from drafts
      where id = ${data.id} and user_id = ${context.userId}
      limit 1
    `;
    if (!rows[0]) return null;
    const files = await sql<{ id: string; filename: string; mime: string; size_bytes: unknown }>`
      select id, filename, mime, size_bytes from attachments
      where draft_id = ${data.id} and owner_user_id = ${context.userId}
    `;
    return {
      ...mapDraftSummary(rows[0]),
      cc: jsonList(rows[0].cc_json),
      bcc: jsonList(rows[0].bcc_json),
      body: rows[0].body ?? "",
      attachments: files.map((f) => ({
        id: f.id,
        filename: f.filename,
        mime: f.mime,
        sizeBytes: num(f.size_bytes),
      })),
    };
  });

export const saveDraft = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return {
      id: str(rec.id) || null,
      threadId: str(rec.threadId) || null,
      to: strList(rec.to),
      cc: strList(rec.cc),
      bcc: strList(rec.bcc),
      subject: str(rec.subject),
      body: str(rec.body),
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ id: string }>> => {
    const to = parseTargets(data.to);
    if (!to.ok) return to;
    const cc = parseTargets(data.cc);
    if (!cc.ok) return cc;
    const bcc = parseTargets(data.bcc);
    if (!bcc.ok) return bcc;
    const roles = dedupeTargets(to.targets, cc.targets, bcc.targets);
    const subject = cleanText(data.subject, 200);
    const body = cleanText(data.body, 100_000);
    const sql = await getSql();
    const uid = context.userId;
    let threadId: string | null = data.threadId;
    if (threadId) {
      const own = await sql<{ ok: number }>`
        select 1 as ok from mailbox_threads
        where user_id = ${uid} and thread_id = ${threadId} limit 1
      `;
      if (!own.length) threadId = null;
    }
    if (data.id) {
      const rows = await sql<{ id: string }>`
        update drafts set
          thread_id = ${threadId},
          to_json = ${JSON.stringify(roles.to.map((item) => item.address))},
          cc_json = ${JSON.stringify(roles.cc.map((item) => item.address))},
          bcc_json = ${JSON.stringify(roles.bcc.map((item) => item.address))},
          subject = ${subject},
          body = ${body},
          updated_at = now()
        where id = ${data.id} and user_id = ${uid}
        returning id
      `;
      if (rows[0]) return { ok: true, id: rows[0].id };
    }
    const id = nid();
    await sql`
      insert into drafts (id, user_id, thread_id, to_json, cc_json, bcc_json, subject, body)
      values (
        ${id}, ${uid}, ${threadId},
        ${JSON.stringify(roles.to)}, ${JSON.stringify(roles.cc)}, ${JSON.stringify(roles.bcc)},
        ${subject}, ${body}
      )
    `;
    return { ok: true, id };
  });

export const deleteDraft = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = str(asRecord(input).id);
    if (!id) throw new Error("Bad request");
    return { id };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql`delete from drafts where id = ${data.id} and user_id = ${context.userId}`;
    return { ok: true };
  });

function safeName(name: string): string {
  const base = name.replace(/[/\\]/g, "").replace(/[^\p{L}\p{N}._ -]+/gu, "").trim();
  return (base || "file").slice(0, 120);
}

export const addAttachment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return {
      draftId: str(rec.draftId),
      filename: str(rec.filename),
      mime: str(rec.mime).toLowerCase(),
      dataBase64: str(rec.dataBase64),
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ attachment: AttachmentMeta }>> => {
    if (!data.draftId) return fail("Save a draft before attaching.");
    if (!MIME.has(data.mime)) return fail("That file type isn't supported.");
    const raw = data.dataBase64.replace(/\s/g, "").replace(/^data:[^,]+,/, "");
    if (raw.length > 450_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
      return fail("Attachments stay under 300 KB.");
    }
    const size = Buffer.from(raw, "base64").length;
    if (!size || size > MAX_FILE) return fail("Attachments stay under 300 KB.");
    const sql = await getSql();
    if (!(await draftOwned(sql, context.userId, data.draftId))) return fail("Draft not found.");
    const count = await sql<{ n: unknown }>`
      select count(*)::int as n from attachments where draft_id = ${data.draftId}
    `;
    if (num(count[0]?.n) >= MAX_FILES) return fail("Three attachments per letter.");
    const id = nid();
    const filename = safeName(data.filename);
    await sql`
      insert into attachments (id, draft_id, owner_user_id, filename, mime, size_bytes, data_base64)
      values (${id}, ${data.draftId}, ${context.userId}, ${filename}, ${data.mime}, ${size}, ${raw})
    `;
    await sql`update drafts set updated_at = now() where id = ${data.draftId}`;
    return { ok: true, attachment: { id, filename, mime: data.mime, sizeBytes: size } };
  });

export const removeAttachment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = str(asRecord(input).id);
    if (!id) throw new Error("Bad request");
    return { id };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql`
      delete from attachments
      where id = ${data.id}
        and owner_user_id = ${context.userId}
        and message_id is null
    `;
    return { ok: true };
  });

export const getAttachment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = str(asRecord(input).id);
    if (!id) throw new Error("Bad request");
    return { id };
  })
  .middleware([authMiddleware])
  .handler(
    async ({
      context,
      data,
    }): Promise<{ filename: string; mime: string; dataBase64: string } | null> => {
      const sql = await getSql();
      const uid = context.userId;
      const rows = await sql<{ filename: string; mime: string; data_base64: string }>`
        select a.filename, a.mime, a.data_base64
        from attachments a
        left join messages m on m.id = a.message_id
        where a.id = ${data.id}
          and (
            (a.message_id is null and a.owner_user_id = ${uid})
            or m.sender_user_id = ${uid}
            or exists (
              select 1 from message_recipients r
              where r.message_id = m.id and r.user_id = ${uid}
            )
          )
        limit 1
      `;
      if (!rows[0]) return null;
      return { filename: rows[0].filename, mime: rows[0].mime, dataBase64: rows[0].data_base64 };
    },
  );

async function copyCarried(sql: Sql, uid: string, messageId: string, ids: string[]) {
  const unique = [...new Set(ids)].slice(0, MAX_FILES);
  if (!unique.length) return;
  const have = await sql<{ n: unknown }>`
    select count(*)::int as n from attachments where message_id = ${messageId}
  `;
  let room = MAX_FILES - num(have[0]?.n);
  for (const id of unique) {
    if (room <= 0) break;
    const rows = await sql<{
      filename: string;
      mime: string;
      size_bytes: unknown;
      data_base64: string;
    }>`
      select a.filename, a.mime, a.size_bytes, a.data_base64
      from attachments a
      join messages m on m.id = a.message_id
      where a.id = ${id}
        and (
          m.sender_user_id = ${uid}
          or exists (
            select 1 from message_recipients r
            where r.message_id = m.id and r.user_id = ${uid}
          )
        )
      limit 1
    `;
    const file = rows[0];
    if (!file || !MIME.has(file.mime)) continue;
    await sql`
      insert into attachments (
        id, message_id, draft_id, owner_user_id, filename, mime, size_bytes, data_base64
      ) values (
        ${nid()}, ${messageId}, null, ${uid},
        ${file.filename}, ${file.mime}, ${num(file.size_bytes)}, ${file.data_base64}
      )
    `;
    room -= 1;
  }
}

async function postAutomated(sql: Sql, threadId: string, fromId: string, toId: string, body: string) {
  const from = await sql<{ display_name: string; local_part: string }>`
    select display_name, local_part from mailboxes where user_id = ${fromId} limit 1
  `;
  const messageId = nid();
  await sql`
    insert into messages (id, thread_id, sender_user_id, body, sender_address, sender_name)
    values (
      ${messageId},
      ${threadId},
      ${fromId},
      ${body},
      ${from[0] ? formatAddress(from[0].local_part) : ""},
      ${from[0]?.display_name ?? ""}
    )
  `;
  await sql`
    insert into message_recipients (id, message_id, user_id, kind)
    values (${nid()}, ${messageId}, ${toId}, 'to')
  `;
  await sql`
    insert into mailbox_threads (
      user_id, thread_id, unread, box, snooze_until, last_message_at, updated_at
    ) values (${toId}, ${threadId}, true, 'inbox', null, now(), now())
    on conflict (user_id, thread_id) do update set
      unread = true,
      box = case
        when mailbox_threads.box in ('trash', 'spam') then mailbox_threads.box
        else 'inbox'
      end,
      snooze_until = null,
      muted = false,
      last_message_at = now(),
      updated_at = now()
  `;
  await sql`
    insert into mailbox_threads (
      user_id, thread_id, unread, box, last_message_at, updated_at
    ) values (${fromId}, ${threadId}, false, 'sent', now(), now())
    on conflict (user_id, thread_id) do update set
      last_message_at = now(),
      updated_at = now()
  `;
}

async function maybeAutomations(
  sql: Sql,
  threadId: string,
  uid: string,
  recipientIds: string[],
  blockedBy: Set<string>,
) {
  if (recipientIds.includes("system") && uid !== "system") {
    const prior = await sql<{ n: unknown }>`
      select count(*)::int as n from messages
      where thread_id = ${threadId} and sender_user_id = 'system' and body = ${DESK_REPLY}
    `;
    if (!num(prior[0]?.n)) await postAutomated(sql, threadId, "system", uid, DESK_REPLY);
  }
  for (const rid of recipientIds) {
    if (rid === uid || rid === "system" || blockedBy.has(rid)) continue;
    const box = await sql<{ away_on: unknown; away_body: string | null }>`
      select away_on, away_body from mailboxes where user_id = ${rid} limit 1
    `;
    const note = (box[0]?.away_body ?? "").trim();
    if (!box[0] || !flag(box[0].away_on) || !note) continue;
    const sent = await sql<{ ok: number }>`
      select 1 as ok from messages
      where thread_id = ${threadId} and sender_user_id = ${rid}
      limit 1
    `;
    if (sent.length) continue;
    await postAutomated(sql, threadId, rid, uid, note);
  }
}

export const sendMail = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    const mode = str(rec.mode);
    if (mode !== "new" && mode !== "reply" && mode !== "replyAll" && mode !== "forward") {
      throw new Error("Bad request");
    }
    return {
      mode,
      threadId: str(rec.threadId) || null,
      draftId: str(rec.draftId) || null,
      to: strList(rec.to),
      cc: strList(rec.cc),
      bcc: strList(rec.bcc),
      subject: str(rec.subject),
      body: str(rec.body),
      carryIds: strList(rec.carryIds).slice(0, MAX_FILES),
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ threadId: string; notice?: string }>> => {
    const parsedTo = parseTargets(data.to);
    if (!parsedTo.ok) return parsedTo;
    const parsedCc = parseTargets(data.cc);
    if (!parsedCc.ok) return parsedCc;
    const parsedBcc = parseTargets(data.bcc);
    if (!parsedBcc.ok) return parsedBcc;
    const roles = dedupeTargets(parsedTo.targets, parsedCc.targets, parsedBcc.targets);
    if (!roles.to.length) return fail("Add at least one recipient.");
    const subject = cleanText(data.subject, 200);
    const body = cleanText(data.body, 100_000);
    const sql = await getSql();
    const uid = context.userId;
    const mine = await loadBox(sql, uid);
    if (!mine) return fail("Claim your @socializor.xyz address first.");

    const all = [...roles.to, ...roles.cc, ...roles.bcc];
    const inside = all.filter((item) => item.kind === "internal");
    const outside = all.filter((item) => item.kind === "external");
    if (outside.length) {
      const gate = await import("@/lib/mail/smtp.server");
      if (!gate.mailTransportConfigured()) {
        return fail(
          "Gmail isn't connected for socializor.xyz yet. You can still write yourself or any @socializor.xyz address.",
        );
      }
    }

    const byLocal = new Map<string, string>();
    for (const item of inside) {
      const found = await sql<{ user_id: string; local_part: string }>`
        select user_id, local_part from mailboxes where local_part = ${item.local} limit 1
      `;
      if (!found[0]) return fail(`No one has claimed ${item.address} yet.`);
      byLocal.set(found[0].local_part, found[0].user_id);
    }

    let threadId = data.threadId;
    const reply = data.mode === "reply" || data.mode === "replyAll";
    if (reply) {
      if (!threadId) return fail("That conversation isn't in your mailbox.");
      const own = await sql<{ ok: number }>`
        select 1 as ok from mailbox_threads
        where user_id = ${uid} and thread_id = ${threadId} limit 1
      `;
      if (!own.length) return fail("That conversation isn't in your mailbox.");
    } else {
      threadId = nid();
      const storedSubject = subject.trim() || "(no subject)";
      await sql`insert into threads (id, subject) values (${threadId}, ${storedSubject})`;
    }

    const draftFiles = data.draftId
      ? await sql<{ n: unknown }>`
          select count(*)::int as n from attachments
          where draft_id = ${data.draftId} and owner_user_id = ${uid}
        `
      : [];
    if (!subject.trim() && !body.trim() && !num(draftFiles[0]?.n) && !data.carryIds.length) {
      return fail("Write a subject, a message, or attach a file.");
    }

    const messageId = nid();
    const fromAddress = formatAddress(mine.local_part);
    try {
      await sql`
        insert into messages (id, thread_id, sender_user_id, body, sender_address, sender_name)
        values (${messageId}, ${threadId}, ${uid}, ${body}, ${fromAddress}, ${mine.display_name})
      `;
      const recs: { userId: string; kind: "to" | "cc" | "bcc" }[] = [
        ...roles.to
          .filter((item) => item.kind === "internal")
          .map((item) => ({ userId: byLocal.get(item.local)!, kind: "to" as const })),
        ...roles.cc
          .filter((item) => item.kind === "internal")
          .map((item) => ({ userId: byLocal.get(item.local)!, kind: "cc" as const })),
        ...roles.bcc
          .filter((item) => item.kind === "internal")
          .map((item) => ({ userId: byLocal.get(item.local)!, kind: "bcc" as const })),
      ];
      for (const rec of recs) {
        await sql`
          insert into message_recipients (id, message_id, user_id, kind)
          values (${nid()}, ${messageId}, ${rec.userId}, ${rec.kind})
        `;
      }
      const recipientIds = [...new Set(recs.map((r) => r.userId))];
      const blockedBy = new Set<string>();
      for (const rid of recipientIds) {
        if (rid === uid) continue;
        const hit = await sql<{ ok: number }>`
          select 1 as ok from blocks
          where user_id = ${rid} and blocked_user_id = ${uid}
          limit 1
        `;
        if (hit.length) blockedBy.add(rid);
      }
      const senderIsRecipient = recipientIds.includes(uid);
      for (const rid of recipientIds) {
        if (rid === uid) {
          await sql`
            insert into mailbox_threads (
              user_id, thread_id, unread, box, snooze_until, last_message_at, updated_at
            ) values (${uid}, ${threadId}, false, 'inbox', null, now(), now())
            on conflict (user_id, thread_id) do update set
              unread = false,
              box = 'inbox',
              snooze_until = null,
              muted = false,
              last_message_at = now(),
              updated_at = now()
          `;
        } else {
          const boxed = blockedBy.has(rid) ? "spam" : "inbox";
          await sql`
            insert into mailbox_threads (
              user_id, thread_id, unread, box, snooze_until, last_message_at, updated_at
            ) values (${rid}, ${threadId}, true, ${boxed}, null, now(), now())
            on conflict (user_id, thread_id) do update set
              unread = true,
              box = ${boxed},
              snooze_until = null,
              muted = false,
              last_message_at = now(),
              updated_at = now()
          `;
        }
      }
      if (!senderIsRecipient) {
        await sql`
          insert into mailbox_threads (
            user_id, thread_id, unread, box, last_message_at, updated_at
          ) values (${uid}, ${threadId}, false, 'sent', now(), now())
          on conflict (user_id, thread_id) do update set
            unread = false,
            box = case
              when mailbox_threads.box in ('trash', 'spam', 'snoozed') then 'inbox'
              else mailbox_threads.box
            end,
            snooze_until = case
              when mailbox_threads.box = 'snoozed' then null
              else mailbox_threads.snooze_until
            end,
            muted = false,
            last_message_at = now(),
            updated_at = now()
        `;
      }
      if (data.draftId && (await draftOwned(sql, uid, data.draftId))) {
        await sql`
          update attachments
          set message_id = ${messageId}, draft_id = null
          where draft_id = ${data.draftId} and owner_user_id = ${uid}
        `;
        await sql`delete from drafts where id = ${data.draftId} and user_id = ${uid}`;
      }
      await copyCarried(sql, uid, messageId, data.carryIds);
      for (const kind of ["to", "cc", "bcc"] as const) {
        for (const item of roles[kind]) {
          if (item.kind !== "external") continue;
          await sql`
            insert into external_recipients (id, message_id, address, kind, status)
            values (${nid()}, ${messageId}, ${item.address}, ${kind}, 'queued')
          `;
        }
      }
      let notice: string | undefined;
      if (outside.length) {
        try {
          const { deliverOutside } = await import("@/lib/mail/smtp.server");
          const sent = await deliverOutside({
            fromAddress,
            fromName: mine.display_name,
            to: roles.to.filter((item) => item.kind === "external").map((item) => item.address),
            cc: roles.cc.filter((item) => item.kind === "external").map((item) => item.address),
            bcc: roles.bcc.filter((item) => item.kind === "external").map((item) => item.address),
            subject: subject.trim() || "(no subject)",
            text: body,
          });
          if (sent.ok) {
            await sql`update external_recipients set status = 'sent', error = '' where message_id = ${messageId}`;
          } else {
            const err = sent.error.slice(0, 300);
            await sql`update external_recipients set status = 'failed', error = ${err} where message_id = ${messageId}`;
            notice = "Saved in Socializor Mail. The outside inbox did not accept it.";
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message.slice(0, 300) : "Outside delivery failed.";
          await sql`update external_recipients set status = 'failed', error = ${msg} where message_id = ${messageId}`;
          notice = "Saved in Socializor Mail. Gmail did not accept this letter.";
        }
      }
      await maybeAutomations(sql, threadId!, uid, recipientIds, blockedBy);
      await sql`update threads set updated_at = now() where id = ${threadId}`;
      return { ok: true, threadId: threadId!, notice };
    } catch (err) {
      await sql`delete from messages where id = ${messageId} and sender_user_id = ${uid}`;
      if (!reply) await sql`delete from threads where id = ${threadId}`;
      const msg = err instanceof Error ? err.message : "";
      console.error("sendMail failed", msg);
      return fail("Couldn't send that letter. Try again.");
    }
  });

const OPS = new Set([
  "archive",
  "trash",
  "spam",
  "inbox",
  "star",
  "unstar",
  "read",
  "unread",
  "important",
  "unimportant",
  "snooze",
  "deleteForever",
  "label",
  "unlabel",
  "mute",
  "unmute",
  "readAll",
]);

export const mutateThreads = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    const op = str(rec.op);
    if (!OPS.has(op)) throw new Error("Bad request");
    const ids = strList(rec.ids).slice(0, 50);
    return {
      op,
      ids,
      labelId: str(rec.labelId) || null,
      snoozeUntil: str(rec.snoozeUntil) || null,
    };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const sql = await getSql();
    const uid = context.userId;
    if (data.op === "readAll") {
      await sql`
        update mailbox_threads
        set unread = false, updated_at = now()
        where user_id = ${uid} and box = 'inbox' and unread = true
      `;
      return { ok: true };
    }
    if (!data.ids.length) return fail("Select a conversation first.");
    if (data.op === "snooze") {
      const when = new Date(data.snoozeUntil ?? "");
      if (Number.isNaN(when.getTime())) return fail("Pick a time to snooze.");
      if (when.getTime() < Date.now() + 30_000) return fail("Snooze needs a future time.");
      if (when.getTime() > Date.now() + 30 * 86_400_000) return fail("Snooze up to 30 days.");
      for (const id of data.ids) {
        await sql`
          update mailbox_threads
          set box = 'snoozed', snooze_until = ${when.toISOString()}::timestamptz, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      }
      return { ok: true };
    }
    if (data.op === "label" || data.op === "unlabel") {
      if (!data.labelId) return fail("Pick a label.");
      const owned = await sql<{ id: string }>`
        select id from labels where id = ${data.labelId} and user_id = ${uid} limit 1
      `;
      if (!owned.length) return fail("That label isn't yours.");
      for (const id of data.ids) {
        if (data.op === "label") {
          await sql`
            insert into thread_labels (user_id, thread_id, label_id)
            select ${uid}, ${id}, ${data.labelId}
            where exists (
              select 1 from mailbox_threads where user_id = ${uid} and thread_id = ${id}
            )
            on conflict do nothing
          `;
        } else {
          await sql`
            delete from thread_labels
            where user_id = ${uid} and thread_id = ${id} and label_id = ${data.labelId}
          `;
        }
        await sql`
          update mailbox_threads set updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      }
      return { ok: true };
    }
    for (const id of data.ids) {
      if (data.op === "deleteForever") {
        await sql`
          delete from mailbox_threads
          where user_id = ${uid} and thread_id = ${id} and box = 'trash'
        `;
        await sql`
          delete from thread_labels where user_id = ${uid} and thread_id = ${id}
        `;
        continue;
      }
      if (data.op === "archive") {
        await sql`
          update mailbox_threads set box = 'archive', snooze_until = null, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "trash") {
        await sql`
          update mailbox_threads set box = 'trash', snooze_until = null, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "spam") {
        await sql`
          update mailbox_threads set box = 'spam', snooze_until = null, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "inbox") {
        await sql`
          update mailbox_threads set box = 'inbox', snooze_until = null, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "star" || data.op === "unstar") {
        await sql`
          update mailbox_threads set starred = ${data.op === "star"}, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "read" || data.op === "unread") {
        await sql`
          update mailbox_threads set unread = ${data.op === "unread"}, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "important" || data.op === "unimportant") {
        await sql`
          update mailbox_threads set important = ${data.op === "important"}, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      } else if (data.op === "mute" || data.op === "unmute") {
        await sql`
          update mailbox_threads set muted = ${data.op === "mute"}, updated_at = now()
          where user_id = ${uid} and thread_id = ${id}
        `;
      }
    }
    if (data.op === "deleteForever") {
      await sql`
        delete from threads t
        where not exists (select 1 from mailbox_threads mt where mt.thread_id = t.id)
      `;
    }
    return { ok: true };
  });

export const createLabel = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ name: str(asRecord(input).name) }))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ label: Label }>> => {
    const name = data.name.replace(/\s+/g, " ").trim();
    if (name.length < 1 || name.length > 24) return fail("Label names are 1–24 characters.");
    if (!/^[\p{L}\p{N} ]+$/u.test(name)) return fail("Labels use letters and numbers.");
    const sql = await getSql();
    const dup = await sql<{ id: string }>`
      select id from labels where user_id = ${context.userId} and lower(name) = lower(${name}) limit 1
    `;
    if (dup.length) return fail("You already have that label.");
    const count = await sql<{ n: unknown }>`
      select count(*)::int as n from labels where user_id = ${context.userId}
    `;
    const color = COLORS[num(count[0]?.n) % COLORS.length] ?? "lime";
    const id = nid();
    await sql`
      insert into labels (id, user_id, name, color) values (${id}, ${context.userId}, ${name}, ${color})
    `;
    return { ok: true, label: { id, name, color } };
  });

export const deleteLabel = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = str(asRecord(input).id);
    if (!id) throw new Error("Bad request");
    return { id };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true }> => {
    const sql = await getSql();
    await sql`delete from labels where id = ${data.id} and user_id = ${context.userId}`;
    return { ok: true };
  });

async function mailboxExists(sql: Sql, userId: string) {
  const rows = await sql<{ user_id: string }>`
    select user_id from mailboxes where user_id = ${userId} limit 1
  `;
  return Boolean(rows[0]);
}

export const listPeople = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ q: str(asRecord(input).q).slice(0, 60) }))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<DirectoryPerson[]> => {
    const q = data.q.trim().toLowerCase().replace(/[%_\\]/g, "");
    const sql = await getSql();
    const uid = context.userId;
    const rows = await sql.query<{
      user_id: string;
      display_name: string;
      local_part: string;
      saved: unknown;
      blocked: unknown;
    }>(
      q
        ? `
          select mb.user_id, mb.display_name, mb.local_part,
            exists(select 1 from contacts c where c.user_id = $1 and c.contact_user_id = mb.user_id) as saved,
            exists(select 1 from blocks b where b.user_id = $1 and b.blocked_user_id = mb.user_id) as blocked
          from mailboxes mb
          where mb.user_id <> $1
            and (mb.local_part ilike $2 or mb.display_name ilike $2)
          order by saved desc, mb.local_part asc
          limit 40
        `
        : `
          select mb.user_id, mb.display_name, mb.local_part,
            exists(select 1 from contacts c where c.user_id = $1 and c.contact_user_id = mb.user_id) as saved,
            exists(select 1 from blocks b where b.user_id = $1 and b.blocked_user_id = mb.user_id) as blocked
          from mailboxes mb
          where mb.user_id <> $1
          order by saved desc, mb.display_name asc
          limit 40
        `,
      q ? [uid, `%${q}%`] : [uid],
    );
    return rows.map((row) => ({
      ...toPerson(row),
      saved: flag(row.saved),
      blocked: flag(row.blocked),
    }));
  });

export const setContact = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return { userId: str(rec.userId), saved: rec.saved === true };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ ok: true }>> => {
    if (!data.userId || data.userId === context.userId) return fail("Pick someone else.");
    const sql = await getSql();
    if (!(await mailboxExists(sql, data.userId))) return fail("That address isn't claimed.");
    if (data.saved) {
      await sql`
        insert into contacts (user_id, contact_user_id)
        values (${context.userId}, ${data.userId})
        on conflict do nothing
      `;
    } else {
      await sql`
        delete from contacts
        where user_id = ${context.userId} and contact_user_id = ${data.userId}
      `;
    }
    return { ok: true };
  });

export const setBlock = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const rec = asRecord(input);
    return { userId: str(rec.userId), blocked: rec.blocked === true };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<MailResult<{ ok: true }>> => {
    if (!data.userId || data.userId === context.userId) return fail("You can't block yourself.");
    const sql = await getSql();
    if (!(await mailboxExists(sql, data.userId))) return fail("That address isn't claimed.");
    if (data.blocked) {
      await sql`
        insert into blocks (user_id, blocked_user_id)
        values (${context.userId}, ${data.userId})
        on conflict do nothing
      `;
    } else {
      await sql`
        delete from blocks
        where user_id = ${context.userId} and blocked_user_id = ${data.userId}
      `;
    }
    return { ok: true };
  });

export const getRouteStatus = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async (): Promise<RouteStatus> => {
    const gate = await import("@/lib/mail/smtp.server");
    return {
      domain: MAIL_DOMAIN,
      host: APP_HOST,
      self: true,
      internal: true,
      outbound: gate.mailTransportConfigured(),
      inbound: gate.inboundConfigured(),
    };
  });

