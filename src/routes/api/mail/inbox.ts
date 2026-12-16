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
          if (!projectId) return Response.json({ ok: true, threads: [], note: "no project" });

          const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
          const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

          // List all documents in the messages subcollection
          const listUrl = `${base}/mail/${local}/messages?key=${apiKey}&pageSize=50`;
          const res = await fetch(listUrl);
          const data = await res.json();

          if (!res.ok) {
            return Response.json({ ok: true, threads: [], debug: data });
          }

          const threads = (data.documents || []).map((doc: any) => ({
            id: doc.name?.split("/").pop() || "",
            from: doc.fields?.from?.stringValue || "",
            to: doc.fields?.to?.stringValue || "",
            subject: doc.fields?.subject?.stringValue || "",
            body: doc.fields?.body?.stringValue || "",
            createdAt: doc.fields?.createdAt?.timestampValue || "",
          }));

          return Response.json({ ok: true, threads, count: threads.length });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : "Failed" });
        }
      },
    },
  },
});
