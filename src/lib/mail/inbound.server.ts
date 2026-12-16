import { getSql } from "@/lib/db";
import { cleanText, formatAddress, parseRoute } from "@/lib/mail/address";
import { deliverOutside, mailTransportConfigured } from "@/lib/mail/smtp.server";

const DESK_REPLY = `Got it. This letter reached Socializor Mail.

Replies stay on socializor.xyz when you write someone here, and they go out to Gmail when you use an outside address.

— Socializor Mail`;

export async function receiveInbound(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
}): Promise<{ ok: true; delivered: number } | { ok: false; error: string }> {
  try {
  const from = parseRoute(input.from);
  if (!from.ok) return { ok: false, error: "The sender address is not valid." };
  let targets = input.to.map((raw) => parseRoute(raw)).filter((item) => item.ok && item.kind === "internal");
  if (!targets.length) {
    // Fallback: treat raw to as internal if it ends with domain
    targets = input.to
      .filter((t) => t.toLowerCase().includes("@socializor.xyz"))
      .map((t) => {
        const local = t.split("@")[0].replace(/.*</, "").trim();
        return { ok: true as const, kind: "internal" as const, local, address: `${local}@socializor.xyz` };
      });
  }
  if (!targets.length) return { ok: false, error: "No @socializor.xyz recipient" };

  const sql = await getSql();
  const subject = cleanText(input.subject, 200).trim() || "(no subject)";
  const body = cleanText(input.text, 100_000);
  const threadId = crypto.randomUUID();
  await sql`insert into threads (id, subject) values (${threadId}, ${subject})`;

  let senderUserId = "inbound";
  let senderName = from.address;
  if (from.kind === "internal") {
    const box = await sql<{ user_id: string; display_name: string }>`
      select user_id, display_name from mailboxes where local_part = ${from.local} limit 1
    `;
    if (box[0]) {
      senderUserId = box[0].user_id;
      senderName = box[0].display_name;
    }
  }

  const messageId = crypto.randomUUID();
  await sql`
    insert into messages (id, thread_id, sender_user_id, body, sender_address, sender_name)
    values (${messageId}, ${threadId}, ${senderUserId}, ${body}, ${from.address}, ${senderName})
  `;

  let delivered = 0;
  const seen = new Set<string>();
  for (const target of targets) {
    if (target.kind !== "internal" || seen.has(target.local)) continue;
    seen.add(target.local);
    let box = await sql<{ user_id: string }>`
      select user_id from mailboxes where local_part = ${target.local} limit 1
    `;
    if (!box[0]) {
      // Auto-create mailbox for this local part so inbound never fails
      const newUid = `mbox_${target.local}`;
      await sql`
        insert into mailboxes (user_id, local_part, display_name, created_at)
        values (${newUid}, ${target.local}, ${target.local}, now())
        on conflict (local_part) do nothing
      `;
      box = await sql<{ user_id: string }>`
        select user_id from mailboxes where local_part = ${target.local} limit 1
      `;
    }
    if (!box[0] || box[0].user_id === senderUserId) continue;
    await sql`
      insert into message_recipients (id, message_id, user_id, kind)
      values (${crypto.randomUUID()}, ${messageId}, ${box[0].user_id}, 'to')
    `;
    await sql`
      insert into mailbox_threads (
        user_id, thread_id, unread, box, snooze_until, last_message_at, updated_at
      ) values (${box[0].user_id}, ${threadId}, true, 'inbox', null, now(), now())
      on conflict (user_id, thread_id) do update set
        unread = true,
        box = 'inbox',
        snooze_until = null,
        muted = false,
        last_message_at = now(),
        updated_at = now()
    `;
    delivered += 1;
    if (box[0].user_id === "system" && from.address !== formatAddress("hello") && mailTransportConfigured()) {
      await deliverOutside({
        fromAddress: formatAddress("hello"),
        fromName: "Socializor Mail",
        to: [from.address],
        cc: [],
        bcc: [],
        subject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
        text: DESK_REPLY,
      });
    }
  }

  if (!delivered) {
    await sql`delete from threads where id = ${threadId}`;
    return { ok: false, error: "That Socializor address is not claimed yet." };
  }
  return { ok: true, delivered };
  } catch (err) {
    console.error('inbound error', err);
    return { ok: false, error: err instanceof Error ? err.message : 'Inbound failed' };
  }
}
