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
          if (!projectId) return Response.json({ ok: true, threads: [], note: "Firebase not configured" });

          const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
          const base = dbId === "(default)"
            ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
            : `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

          const listUrl = `${base}/mail/${local}/messages${apiKey ? `?key=${apiKey}` : ""}`;
          const res = await fetch(listUrl);
          if (!res.ok) return Response.json({ ok: true, threads: [] });
          const data = await res.json();
          const threads = (data.documents || []).map((doc: any) => ({
            id: doc.name.split("/").pop(),
            from: doc.fields?.from?.stringValue || "",
            to: doc.fields?.to?.stringValue || "",
            subject: doc.fields?.subject?.stringValue || "",
            body: doc.fields?.body?.stringValue || "",
            createdAt: doc.fields?.createdAt?.timestampValue || "",
          }));
          return Response.json({ ok: true, threads });
        } catch (err) {
          return Response.json({ ok: true, threads: [], error: err instanceof Error ? err.message : "Failed" });
        }
      },
    },
  },
});
