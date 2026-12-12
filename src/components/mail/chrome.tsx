import { cn } from "@/lib/cn";

export function Mark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink font-display text-sm font-extrabold text-lime">
        S
      </span>
      {compact ? null : (
        <span className="truncate font-display text-lg font-extrabold tracking-tight">Socializor Mail</span>
      )}
    </span>
  );
}

export function Avatar({ name, tone = "ink" }: { name: string; tone?: "ink" | "lime" }) {
  const letter = (name.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold",
        tone === "ink" ? "bg-ink text-lime" : "bg-lime text-ink",
      )}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}

export function BootScreen() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="text-center">
        <Mark />
        <p className="mt-4 text-sm text-muted">Opening your inbox…</p>
      </div>
    </main>
  );
}

export function LiveDot() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted">
      <span className="live-dot size-2 animate-pulse rounded-full bg-lime motion-reduce:animate-none" />
      Live
    </span>
  );
}
