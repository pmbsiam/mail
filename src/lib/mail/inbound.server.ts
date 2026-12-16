export async function receiveInbound(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
}): Promise<{ ok: true; delivered: number } | { ok: false; error: string }> {
  try {
    const { initializeApp, cert, getApps } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');

    if (!getApps().length) {
      const projectId = process.env.FIREBASE_PROJECT_ID;
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
      const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
      if (!projectId || !clientEmail || !privateKey) {
        return { ok: false, error: 'Firebase admin not configured' };
      }
      initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
    }
    const dbId = process.env.FIREBASE_DATABASE_ID || '(default)';
    const db = getFirestore(dbId === '(default)' ? undefined : dbId);

    const subject = (input.subject || "(no subject)").slice(0, 200);
    const body = (input.text || "").slice(0, 100000);
    const fromAddr = (input.from || "unknown").slice(0, 254);

    const locals: string[] = [];
    for (const raw of input.to) {
      const clean = raw.toLowerCase().replace(/.*</, "").replace(/>.*/, "").trim();
      if (clean.endsWith("@socializor.xyz")) {
        const local = clean.split("@")[0];
        if (local && !locals.includes(local)) locals.push(local);
      }
    }
    if (!locals.length) return { ok: false, error: "No socializor.xyz recipient" };

    let delivered = 0;
    for (const local of locals) {
      await db.collection('mail').doc(local).collection('messages').doc().set({
        from: fromAddr,
        to: `${local}@socializor.xyz`,
        subject,
        body,
        createdAt: new Date(),
        read: false,
      });
      delivered++;
    }
    return { ok: true, delivered };
  } catch (err) {
    console.error("inbound error", err);
    return { ok: false, error: err instanceof Error ? err.message : "Inbound failed" };
  }
}
