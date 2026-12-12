export const MAIL_DOMAIN = "socializor.xyz";
export const APP_HOST = "mail.socializor.xyz";

const LOCAL_RE = /^[a-z0-9](?:[a-z0-9._]{1,22}[a-z0-9])$/;
const OUTSIDE_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

const RESERVED = new Set([
  "admin",
  "administrator",
  "support",
  "postmaster",
  "abuse",
  "noreply",
  "no-reply",
  "mail",
  "root",
  "security",
  "system",
  "genz",
  "genzmail",
  "hello",
  "socializor",
  "webmaster",
  "hostmaster",
]);

export type AddressReason = "empty" | "external" | "invalid" | "reserved";

export type ParsedAddress = { ok: true; local: string } | { ok: false; reason: AddressReason };

export type RouteAddress =
  | { ok: true; kind: "internal"; local: string; address: string }
  | { ok: true; kind: "external"; address: string }
  | { ok: false; reason: AddressReason };

export function parseAddress(raw: string): ParsedAddress {
  const loose = unwrap(raw);
  if (!loose.ok) return loose;
  if (!loose.value.includes("@")) return checkLocal(loose.value, false);
  const split = splitAt(loose.value);
  if (!split) return { ok: false, reason: "invalid" };
  if (split.domain !== MAIL_DOMAIN) return { ok: false, reason: "external" };
  return checkLocal(split.local, false);
}

/** Send path: @socializor.xyz stays inside the app. Any other real address goes outside (Gmail and the rest). */
export function parseRoute(raw: string): RouteAddress {
  const loose = unwrap(raw);
  if (!loose.ok) return loose;
  if (!loose.value.includes("@")) {
    const local = checkLocal(loose.value, true);
    if (!local.ok) return local;
    return { ok: true, kind: "internal", local: local.local, address: formatAddress(local.local) };
  }
  const split = splitAt(loose.value);
  if (!split) return { ok: false, reason: "invalid" };
  if (split.domain === MAIL_DOMAIN) {
    const local = checkLocal(split.local, true);
    if (!local.ok) return local;
    return { ok: true, kind: "internal", local: local.local, address: formatAddress(local.local) };
  }
  if (!OUTSIDE_RE.test(loose.value) || loose.value.length > 254) return { ok: false, reason: "invalid" };
  return { ok: true, kind: "external", address: loose.value };
}

export function formatAddress(local: string): string {
  return `${local}@${MAIL_DOMAIN}`;
}

export function displayAddress(value: string): string {
  const s = value.trim();
  if (!s) return s;
  if (s.includes("@")) return s;
  return formatAddress(s);
}

export function addressError(reason: AddressReason): string {
  switch (reason) {
    case "external":
      return "Use only the name. The address becomes name@socializor.xyz.";
    case "reserved":
      return "That address is reserved.";
    case "invalid":
      return "Use a name, name@socializor.xyz, or a full address like name@gmail.com.";
    default:
      return "Enter an address.";
  }
}

export function cleanDisplayName(raw: string): string | null {
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length < 1 || s.length > 40) return null;
  if (!/^[\p{L}\p{N} .'_-]+$/u.test(s)) return null;
  return s;
}

export function suggestLocal(name: string, email: string | null): string {
  const fromEmail = email?.split("@")[0] ?? "";
  const source = (fromEmail || name || "").toLowerCase();
  const base = source
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 24);
  const parsed = checkLocal(base, false);
  return parsed.ok ? parsed.local : "";
}

export function cleanText(raw: string, max: number): string {
  return raw.replace(new RegExp(String.fromCharCode(0), "g"), "").slice(0, max);
}

function unwrap(raw: string): { ok: true; value: string } | { ok: false; reason: AddressReason } {
  let s = raw.trim().toLowerCase();
  if (!s) return { ok: false, reason: "empty" };
  if (/[\s<>"'\\]/.test(s) && !s.includes("<")) return { ok: false, reason: "invalid" };
  const named = s.match(/<([^>]+)>\s*$/);
  if (named) s = named[1].trim();
  if (s.startsWith("<") && s.endsWith(">")) s = s.slice(1, -1).trim();
  if (!s || /[\s"'\\]/.test(s)) return { ok: false, reason: "invalid" };
  return { ok: true, value: s };
}

function splitAt(value: string): { local: string; domain: string } | null {
  const at = value.lastIndexOf("@");
  if (at <= 0 || at === value.length - 1) return null;
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (!domain || domain.includes("@") || local.includes("@")) return null;
  return { local, domain };
}

function checkLocal(local: string, allowReserved: boolean): ParsedAddress {
  if (!LOCAL_RE.test(local) || local.includes("..")) return { ok: false, reason: "invalid" };
  if (!allowReserved && RESERVED.has(local)) return { ok: false, reason: "reserved" };
  return { ok: true, local };
}
