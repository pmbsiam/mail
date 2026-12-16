import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";

export const Route = createFileRoute("/api/mail/inbox")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const email = url.searchParams.get("email") || "";
        const local = email.split("@")[0]?.toLowerCase();
        if (!local) return Response.json({ ok: false, error: "email required" }, { status: 400 });

        const sql = await getSql();
        // Find or create mailbox
        let box = await sql`select user_id from mailboxes where local_part = ${local} limit 1`;
        if (!box[0]) {
          const uid = `mbox_${local}`;
          await sql`insert into mailboxes (user_id, local_part, display_name, created_at) values (${uid}, ${local}, ${local}, now()) on conflict (local_part) do nothing`;
          box = await sql`select user_id from mailboxes where local_part = ${local} limit 1`;
        }
        const userId = box[0]?.user_id;
        if (!userId) return Response.json({ ok: true, threads: [] });

        const threads = await sql`
          select t.id, t.subject, m.body, m.sender_address, m.created_at
          from mailbox_threads mt
          join threads t on t.id = mt.thread_id
          join messages m on m.thread_id = t.id
          where mt.user_id = ${userId}
          order by m.created_at desc
          limit 50
        `;
        return Response.json({ ok: true, threads });
      },
    },
  },
});
