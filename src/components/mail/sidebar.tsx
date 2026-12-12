import {
  Archive,
  Ban,
  BellOff,
  Clock,
  FileEdit,
  Inbox,
  Mail,
  Plus,
  Send,
  Star,
  Tag,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { UserButton } from "@/lib/auth/gates";
import { cn } from "@/lib/cn";
import type { FolderId, Label, NavData } from "@/lib/mail/types";
import { LiveDot } from "@/components/mail/chrome";

export type MailView =
  | { kind: "folder"; folder: FolderId }
  | { kind: "label"; labelId: string }
  | { kind: "people" };

const ITEMS: { id: FolderId; label: string; icon: LucideIcon }[] = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "starred", label: "Starred", icon: Star },
  { id: "snoozed", label: "Snoozed", icon: Clock },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileEdit },
  { id: "archive", label: "Archive", icon: Archive },
  { id: "spam", label: "Spam", icon: Ban },
  { id: "muted", label: "Muted", icon: BellOff },
  { id: "trash", label: "Trash", icon: Trash2 },
  { id: "all", label: "All mail", icon: Mail },
];

function badge(view: FolderId, nav: NavData | undefined): number {
  if (!nav) return 0;
  if (view === "inbox") return nav.inboxUnread;
  if (view === "drafts") return nav.drafts;
  if (view === "spam") return nav.spamUnread;
  return 0;
}

export function Sidebar({
  view,
  nav,
  address,
  open,
  onView,
  onCompose,
  onNote,
  onSettings,
  onCreateLabel,
  onDeleteLabel,
  onClose,
}: {
  view: MailView;
  nav: NavData | undefined;
  address: string;
  open: boolean;
  onView: (view: MailView) => void;
  onCompose: () => void;
  onNote: () => void;
  onSettings: () => void;
  onCreateLabel: (name: string) => void;
  onDeleteLabel: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-ink/40 lg:hidden"
          onClick={onClose}
        />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-paper lg:static lg:z-0 lg:w-60 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex items-center justify-between px-3 pt-4 lg:hidden">
          <LiveDot />
          <button type="button" aria-label="Close menu" className="grid size-11 place-items-center" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={onCompose}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 font-display text-base font-extrabold text-lime hover:opacity-90"
          >
            <Plus className="size-4" />
            Compose
          </button>
          <button
            type="button"
            onClick={onNote}
            className="mt-2 min-h-11 w-full rounded-xl text-sm font-semibold text-muted hover:bg-sand hover:text-ink"
          >
            Note to self
          </button>
        </div>
        <nav aria-label="Folders" className="mt-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
          {ITEMS.map((item) => {
            const active = view.kind === "folder" && view.folder === item.id;
            const count = badge(item.id, nav);
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onView({ kind: "folder", folder: item.id })}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium",
                  active ? "bg-ink text-lime" : "text-ink hover:bg-sand",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {count > 0 ? (
                  <span className={cn("tabular-nums text-xs font-semibold", active ? "text-lime" : "text-ink")}>
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onView({ kind: "people" })}
            className={cn(
              "mt-2 flex min-h-11 items-center gap-3 rounded-lg px-3 text-left text-sm font-medium",
              view.kind === "people" ? "bg-ink text-lime" : "text-ink hover:bg-sand",
            )}
          >
            <Users className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">People</span>
          </button>
          <div className="mt-3 border-t border-line pt-3">
            <p className="flex items-center gap-2 px-3 pb-1 text-xs font-semibold tracking-wide text-muted">
              <Tag className="size-3.5" />
              Labels
            </p>
            {(nav?.labels ?? []).map((label) => (
              <LabelRow
                key={label.id}
                label={label}
                active={view.kind === "label" && view.labelId === label.id}
                onOpen={() => onView({ kind: "label", labelId: label.id })}
                onDelete={() => onDeleteLabel(label.id)}
              />
            ))}
            <LabelCreate onCreate={onCreateLabel} />
          </div>
        </nav>
        <div className="border-t border-line px-3 py-3">
          <button type="button" onClick={onSettings} className="mb-2 w-full truncate text-left text-xs text-muted hover:text-ink">
            {address}
          </button>
          <UserButton />
        </div>
      </aside>
    </>
  );
}

function LabelRow({
  label,
  active,
  onOpen,
  onDelete,
}: {
  label: Label;
  active: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <div className={cn("group flex min-h-11 items-center rounded-lg pr-1", active ? "bg-ink" : "hover:bg-sand")}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left text-sm">
        <span
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            label.color === "lime" && "bg-lime",
            label.color === "ink" && (active ? "bg-lime" : "bg-ink"),
            label.color === "sand" && "border border-line bg-sand",
          )}
        />
        <span className={cn("truncate", active && "text-lime")}>{label.name}</span>
      </button>
      <button
        type="button"
        aria-label={`Delete ${label.name}`}
        onClick={onDelete}
        className={cn("grid size-8 place-items-center rounded-md", active ? "text-lime" : "text-muted")}
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

function LabelCreate({ onCreate }: { onCreate: (name: string) => void }) {
  return (
    <form
      className="mt-1 flex items-center gap-1 px-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const name = String(data.get("name") ?? "");
        if (!name.trim()) return;
        onCreate(name);
        e.currentTarget.reset();
      }}
    >
      <input
        name="name"
        aria-label="New label"
        placeholder="New label"
        maxLength={24}
        className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm outline-none placeholder:text-muted focus-visible:bg-sheet"
      />
      <button type="submit" aria-label="Add label" className="grid size-11 place-items-center rounded-lg hover:bg-sand">
        <Plus className="size-4" />
      </button>
    </form>
  );
}
