import { createFileRoute } from "@tanstack/react-router";
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function getDb() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    if (!projectId || !clientEmail || !privateKey) throw new Error('Firebase admin missing');
    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
  }
  const dbId = process.env.FIREBASE_DATABASE_ID || '(default)';
  return getFirestore(dbId === '(default)' ? undefined : dbId);
}

export const Route = createFileRoute("/api/mail/inbox")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const email = url.searchParams.get("email") || "";
          const local = email.split("@")[0]?.toLowerCase();
          if (!local) return Response.json({ ok: false, error: "email required" }, { status: 400 });

          const db = getDb();
          const snap = await db.collection('mail').doc(local).collection('messages')
            .orderBy('createdAt', 'desc').limit(50).get();
          const threads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          return Response.json({ ok: true, threads });
        } catch (err) {
          return Response.json({ ok: false, error: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
        }
      },
    },
  },
});
