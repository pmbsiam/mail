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

          // Lazy import to avoid crash if firebase-admin fails
          const { initializeApp, cert, getApps } = await import('firebase-admin/app');
          const { getFirestore } = await import('firebase-admin/firestore');

          if (!getApps().length) {
            const projectId = process.env.FIREBASE_PROJECT_ID;
            const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
            const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
            if (!projectId || !clientEmail || !privateKey) {
              return Response.json({ ok: true, threads: [], note: 'Firebase not configured' });
            }
            initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
          }
          const dbId = process.env.FIREBASE_DATABASE_ID || '(default)';
          const db = getFirestore(dbId === '(default)' ? undefined : dbId);

          const snap = await db.collection('mail').doc(local).collection('messages')
            .orderBy('createdAt', 'desc').limit(50).get();
          const threads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          return Response.json({ ok: true, threads });
        } catch (err) {
          console.error('inbox error', err);
          return Response.json({ ok: true, threads: [], error: err instanceof Error ? err.message : 'Failed' });
        }
      },
    },
  },
});
