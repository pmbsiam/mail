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

          const { initializeApp, cert, getApps } = await import('firebase-admin/app');
          const { getFirestore } = await import('firebase-admin/firestore');

          if (!getApps().length) {
            const projectId = process.env.FIREBASE_PROJECT_ID;
            const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
            const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
            if (!projectId || !clientEmail || !privateKey) {
              return Response.json({ ok: false, error: "Firebase not configured" }, { status: 500 });
            }
            initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
          }
          const dbId = process.env.FIREBASE_DATABASE_ID || '(default)';
          const db = getFirestore(dbId === '(default)' ? undefined : dbId);

          // Save to sender's sent
          const fromLocal = from.split("@")[0];
          await db.collection('mail').doc(fromLocal).collection('sent').doc().set({
            from, to, subject, body: text || "", createdAt: new Date(),
          });

          // If recipient is socializor.xyz, save to their inbox
          if (to.endsWith("@socializor.xyz")) {
            const toLocal = to.split("@")[0];
            await db.collection('mail').doc(toLocal).collection('messages').doc().set({
              from, to, subject, body: text || "", createdAt: new Date(), read: false,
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
