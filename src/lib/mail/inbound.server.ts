import { getSql } from "@/lib/db";

export async function receiveInbound(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
}): Promise<{ ok: true; delivered: number } | { ok: false; error: string }> {
  try {
    const sql = await getSql();
    const subject = (input.subject || "(no subject)").slice(0, 200);
    const body = (input.text || "").slice(0, 100000);
    const fromAddr = (input.from || "unknown").slice(0, 254);

    // Extract local parts from to addresses
    const locals: string[] = [];
    for (const raw of input.to) {
      const clean = raw.toLowerCase().replace(/.*</, "").replace(/>.*/, "").trim();
      if (clean.endsWith("@socializor.xyz")) {
        const local = clean.split("@")[0];
        if (local && !locals.includes(local)) locals.push(local);
      }
    }
    if (!locals.length) {
      return { ok: false, error: "No socializor.xyz recipient in: " + input.to.join(",") };
    }

    const threadId = crypto.randomUUID();
    await sql`insert into threads (id, subject) values (${threadId}, ${subject})`;

    const messageId = crypto.randomUUID();
    await sql`
      insert into messages (id, thread_id, sender_user_id, body, sender_address, sender_name)
      values (${messageId}, ${threadId}, 'inbound', ${body}, ${fromAddr}, ${fromAddr})
    `;

    let delivered = 0;
    for (const local of locals) {
      // Ensure mailbox exists
      const uid = `mbox_${local}`;
      await sql`
        insert into mailboxes (user_id, local_part, display_name, created_at)
        values (${uid}, ${local}, ${local}, now())
        on conflict (local_part) do nothing
      `;
      const box = await sql`select user_id from mailboxes where local_part = ${local} limit 1`;
      const userId = box[0]?.user_id;
      if (!userId) continue;

      await sql`
        insert into message_recipients (id, message_id, user_id, kind)
        values (${crypto.randomUUID()}, ${messageId}, ${userId}, 'to')
      `;
      await sql`
        insert into mailbox_threads (user_id, thread_id, unread, box, last_message_at, updated_at)
        values (${userId}, ${threadId}, true, 'inbox', now(), now())
        on conflict (user_id, thread_id) do update set unread = true, box = 'inbox', last_message_at = now()
      `;
      delivered++;
    }

    return { ok: true, delivered };
  } catch (err) {
    console.error("inbound error", err);
    return { ok: false, error: err instanceof Error ? err.message : "Inbound failed" };
  }
}
