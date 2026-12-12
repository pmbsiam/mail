import { useEffect, useState } from "react";
import { UserButton } from "@/lib/auth/gates";
import { addressError, parseAddress, suggestLocal } from "@/lib/mail/address";
import { checkHandle, claimMailbox } from "@/lib/mail/server";
import type { AppUser } from "@/lib/auth/use-current-user";
import { Mark } from "@/components/mail/chrome";

export function ClaimScreen({ user, onClaimed }: { user: AppUser; onClaimed: () => void }) {
  const [local, setLocal] = useState(() => suggestLocal(user.displayName ?? "", user.primaryEmail));
  const [name, setName] = useState(user.displayName ?? "");
  const [status, setStatus] = useState<"idle" | "checking" | "ok" | "bad">("idle");
  const [reason, setReason] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const parsed = parseAddress(local);
    if (!parsed.ok) {
      setStatus(local.trim() ? "bad" : "idle");
      setReason(local.trim() ? addressError(parsed.reason) : null);
      return;
    }
    setStatus("checking");
    const timer = window.setTimeout(() => {
      void checkHandle({ data: { localPart: parsed.local } })
        .then((res) => {
          setStatus(res.available ? "ok" : "bad");
          setReason(res.reason);
        })
        .catch(() => {
          setStatus("bad");
          setReason("Couldn't check that name.");
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [local]);

  async function submit() {
    setSaving(true);
    const res = await claimMailbox({ data: { localPart: local, displayName: name } });
    setSaving(false);
    if (!res.ok) {
      setStatus("bad");
      setReason(res.error);
      return;
    }
    onClaimed();
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-5 py-10">
      <div className="w-full min-w-0 max-w-lg">
        <div className="mb-10 flex items-center justify-between gap-3">
          <Mark />
          <UserButton />
        </div>
        <p className="text-xs font-semibold tracking-[0.22em] text-muted">YOUR ADDRESS</p>
        <h1 className="mt-3 break-words font-display text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
          Pick the name before @socializor.xyz
        </h1>
        <p className="mt-4 break-all font-display text-2xl font-extrabold sm:text-3xl">
          {local.trim() || "you"}
          <span className="text-muted">@socializor.xyz</span>
        </p>
        <form
          className="mt-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="block text-sm font-semibold">
            Address name
            <input
              value={local}
              onChange={(e) => setLocal(e.target.value.toLowerCase())}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-sheet px-3 text-base font-normal outline-none focus-visible:border-ink"
            />
          </label>
          <label className="block text-sm font-semibold">
            Display name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-sheet px-3 text-base font-normal outline-none focus-visible:border-ink"
            />
          </label>
          <p className="min-h-5 text-sm text-muted">
            {status === "checking" ? "Checking…" : reason ? reason : status === "ok" ? "That's yours." : "Letters, numbers, dots, underscores."}
          </p>
          <button
            type="submit"
            disabled={saving || status !== "ok" || !name.trim()}
            className="min-h-12 w-full rounded-xl bg-ink text-base font-semibold text-lime disabled:opacity-40"
          >
            {saving ? "Claiming…" : "Claim this address"}
          </button>
          <p className="text-sm text-muted">ঠিকানা হবে name@socializor.xyz। নিজেকে, অন্য Socializor ঠিকানায়, এবং Gmail-এ পাঠানো যাবে।</p>
        </form>
      </div>
    </main>
  );
}
