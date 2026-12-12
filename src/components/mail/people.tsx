import { Ban, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DirectoryPerson } from "@/lib/mail/types";
import { Avatar } from "@/components/mail/chrome";

export function PeopleList({
  people,
  loading,
  query,
  onWrite,
  onSave,
  onBlock,
}: {
  people: DirectoryPerson[];
  loading: boolean;
  query: string;
  onWrite: (local: string) => void;
  onSave: (userId: string, saved: boolean) => void;
  onBlock: (userId: string, blocked: boolean) => void;
}) {
  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-sheet md:border-r md:border-line">
      <header className="flex h-12 shrink-0 items-center justify-between px-4">
        <h2 className="font-display text-lg font-extrabold">{query ? "People · search" : "People"}</h2>
        <span className="text-xs tabular-nums text-muted">{loading ? "…" : people.length}</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <p className="px-4 py-8 text-sm text-muted">Looking up addresses…</p>
        ) : people.length === 0 ? (
          <p className="px-5 py-16 text-sm leading-relaxed text-pretty text-muted">
            {query
              ? `No address matches “${query}”.`
              : "Nobody else has claimed an address yet. Send a note to yourself, or write hello@socializor.xyz."}
          </p>
        ) : (
          <ul>
            {people.map((person) => (
              <li key={person.userId} className="flex items-center gap-2 border-b border-line px-3 py-3">
                <Avatar name={person.name} tone={person.userId === "system" ? "lime" : "ink"} />
                <button type="button" onClick={() => onWrite(person.address)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold">{person.name}</span>
                  <span className="block truncate text-xs text-muted">{person.address}</span>
                </button>
                <button
                  type="button"
                  aria-label={person.saved ? `Unsave ${person.name}` : `Save ${person.name}`}
                  onClick={() => onSave(person.userId, !person.saved)}
                  className="grid size-11 place-items-center"
                >
                  <Star className={cn("size-4", person.saved ? "fill-ink text-ink" : "text-muted")} />
                </button>
                <button
                  type="button"
                  aria-label={person.blocked ? `Unblock ${person.name}` : `Block ${person.name}`}
                  onClick={() => onBlock(person.userId, !person.blocked)}
                  className={cn("grid size-11 place-items-center", person.blocked ? "text-ink" : "text-muted")}
                >
                  <Ban className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
