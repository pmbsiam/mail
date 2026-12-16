export async function receiveInbound(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
}): Promise<{ ok: true; delivered: number } | { ok: false; error: string }> {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const apiKey = process.env.FIREBASE_API_KEY;
    if (!projectId) return { ok: false, error: "FIREBASE_PROJECT_ID missing" };

    const subject = (input.subject || "(no subject)").slice(0, 200);
    // Extract plain text body from raw MIME email
    let body = "";
    const raw = input.text || "";
    // Find text/plain part
    const plainMatch = raw.match(/Content-Type:\s*text\/plain[^]*?\r?\n\r?\n([^]*?)(?=\r?\n--|$)/i);
    if (plainMatch && plainMatch[1]) {
      body = plainMatch[1].trim();
    } else {
      // Try to find content after the last blank line before boundary
      const parts = raw.split(/\r?\n\r?\n/);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i].trim();
        if (p && !p.startsWith("Content-") && !p.startsWith("--") && !p.includes("Received:") && p.length < 5000) {
          body = p;
          break;
        }
      }
    }
    if (!body) body = "(no content)";
    body = body.slice(0, 10000);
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

    const dbId = process.env.FIREBASE_DATABASE_ID || "(default)";
    const base = dbId === "(default)"
      ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
      : `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;

    let delivered = 0;
    for (const local of locals) {
      const docId = crypto.randomUUID();
      const url = `${base}/mail/${local}/messages/${docId}${apiKey ? `?key=${apiKey}` : ""}`;
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            from: { stringValue: fromAddr },
            to: { stringValue: `${local}@socializor.xyz` },
            subject: { stringValue: subject },
            body: { stringValue: body },
            createdAt: { timestampValue: new Date().toISOString() },
            read: { booleanValue: false },
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, error: `Firestore ${res.status}: ${errText.slice(0, 200)}` };
      }
      delivered++;
    }
    if (delivered === 0) {
      return { ok: false, error: `No delivery. locals=${locals.join(",")} project=${projectId} db=${dbId}` };
    }
    return { ok: true, delivered };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Inbound failed" };
  }
}
