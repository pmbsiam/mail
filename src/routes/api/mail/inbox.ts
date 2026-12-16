import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/mail/inbox")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const email = url.searchParams.get("email") || "";
          const local = email.split("@")[0]?.toLowerCase();
          if (!local) return Response.json({ ok: true, threads: [] });

          const projectId = process.env.FIREBASE_PROJECT_ID;
          const apiKey = process.env.FIREBASE_API_KEY;
          if (!projectId || !apiKey) return Response.json({ ok: true, threads: [], note: "missing config" });

          const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
          const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

          // Use runQuery to list documents
          const queryUrl = `${base}:runQuery?key=${apiKey}`;
          const res = await fetch(queryUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: "messages" }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: "to" },
                    op: "EQUAL",
                    value: { stringValue: `${local}@socializor.xyz` },
                  },
                },
                limit: 50,
              },
            }),
          });

          const data = await res.json();
          if (!res.ok) {
            return Response.json({ ok: true, threads: [], debug: data });
          }

          const threads = (Array.isArray(data) ? data : [])
            .filter((item: any) => item.document)
            .map((item: any) => ({
              id: item.document.name?.split("/").pop() || "",
              from: item.document.fields?.from?.stringValue || "",
              to: item.document.fields?.to?.stringValue || "",
              subject: item.document.fields?.subject?.stringValue || "",
              body: item.document.fields?.body?.stringValue || "",
              createdAt: item.document.fields?.createdAt?.timestampValue || "",
            }));

          return Response.json({ ok: true, threads, count: threads.length });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Failed" });
        }
      },
    },
  },
});
