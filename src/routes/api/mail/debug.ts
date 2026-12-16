import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/mail/debug")({
  server: {
    handlers: {
      GET: async () => {
        const projectId = process.env.FIREBASE_PROJECT_ID || "NOT_SET";
        const dbId = process.env.FIREBASE_DATABASE_ID || "NOT_SET";
        const apiKey = process.env.FIREBASE_API_KEY ? "SET" : "NOT_SET";

        const base = dbId === "NOT_SET" || dbId === "(default)"
          ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
          : `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

        const testUrl = `${base}/mail/test/messages/debug${process.env.FIREBASE_API_KEY ? `?key=${process.env.FIREBASE_API_KEY}` : ""}`;
        let writeResult = "not tested";
        try {
          const res = await fetch(testUrl, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fields: { test: { stringValue: "debug" }, createdAt: { timestampValue: new Date().toISOString() } },
            }),
          });
          writeResult = `${res.status}: ${(await res.text()).slice(0, 300)}`;
        } catch (err) {
          writeResult = err instanceof Error ? err.message : "error";
        }

        return Response.json({ projectId, dbId, apiKey, base, writeResult });
      },
    },
  },
});
