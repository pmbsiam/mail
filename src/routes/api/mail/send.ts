import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/mail/send")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { from, to, subject, text } = body;
          if (!from || !to || !subject) {
            return Response.json({ ok: false, error: "from, to, subject required" }, { status: 400 });
          }

          const projectId = process.env.FIREBASE_PROJECT_ID;
          const apiKey = process.env.FIREBASE_API_KEY;
          if (!projectId) return Response.json({ ok: false, error: "Firebase not configured" }, { status: 500 });

          const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
          const base = dbId === "(default)"
            ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
            : `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

          const fromLocal = from.split("@")[0];
          const docId = crypto.randomUUID();
          await fetch(`${base}/mail/${fromLocal}/sent/${docId}${apiKey ? `?key=${apiKey}` : ""}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fields: {
                from: { stringValue: from },
                to: { stringValue: to },
                subject: { stringValue: subject },
                body: { stringValue: text || "" },
                createdAt: { timestampValue: new Date().toISOString() },
              },
            }),
          });

          if (to.endsWith("@socializor.xyz")) {
            const toLocal = to.split("@")[0];
            const inboxId = crypto.randomUUID();
            await fetch(`${base}/mail/${toLocal}/messages/${inboxId}${apiKey ? `?key=${apiKey}` : ""}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fields: {
                  from: { stringValue: from },
                  to: { stringValue: to },
                  subject: { stringValue: subject },
                  body: { stringValue: text || "" },
                  createdAt: { timestampValue: new Date().toISOString() },
                  read: { booleanValue: false },
                },
              }),
            });
          }

          return Response.json({ ok: true });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Send failed" }, { status: 500 });
        }
      },
    },
  },
});
