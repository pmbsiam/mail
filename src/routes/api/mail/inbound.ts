import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { receiveInbound } from "@/lib/mail/inbound.server";

export const Route = createFileRoute("/api/mail/inbound")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = env("INBOUND_MAIL_SECRET");
        const header = request.headers.get("x-socializor-secret");
        if (!secret || header !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ ok: false, error: "Expected JSON." }, { status: 400 });
        }
        const rec = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
        const from = typeof rec.from === "string" ? rec.from : "";
        const subject = typeof rec.subject === "string" ? rec.subject : "";
        const text = typeof rec.text === "string" ? rec.text : typeof rec.body === "string" ? rec.body : "";
        const toRaw = rec.to;
        const to = Array.isArray(toRaw)
          ? toRaw.filter((item): item is string => typeof item === "string")
          : typeof toRaw === "string"
            ? toRaw.split(",").map((item) => item.trim())
            : [];
        const result = await receiveInbound({ from, to, subject, text });
        return Response.json(result, { status: result.ok ? 200 : 400 });
      },
    },
  },
});
