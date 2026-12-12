import { createFileRoute, Link } from "@tanstack/react-router";
import { GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { SignInGate } from "@/lib/auth/gates";
import { Mark } from "@/components/mail/chrome";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6 py-16">
      <div className="w-full min-w-0 max-w-md">
        <Mark />
        <p className="mt-10 break-words text-xs font-semibold tracking-[0.14em] text-muted sm:tracking-[0.22em]">MAIL.SOCIALIZOR.XYZ</p>
        <h1 className="mt-3 break-words font-display text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
          Your address on socializor.xyz.
        </h1>
        <span className="mt-4 block h-2 w-16 bg-lime" aria-hidden="true" />
        <p className="mt-5 text-base leading-relaxed text-pretty text-muted">
          Sign in with Google or X and claim a name like{" "}
          <span className="text-ink">xyz123@socializor.xyz</span>. Write yourself, anyone else on
          Socializor, or a Gmail address.
        </p>
        <p className="mt-3 text-sm text-muted">Google বা X — দুটো দিয়েই ঢুকতে পারবেন। নিজেকে, অন্যদের, বা Gmail-এ।</p>
        <div className="mt-8 min-h-12">
          <SignInGate fallback={<ProviderButtons />}>
            <Link
              to="/"
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-lime"
            >
              Open your inbox
            </Link>
          </SignInGate>
        </div>
      </div>
    </main>
  );
}

function ProviderButtons() {
  if (!GROK_PROVIDERS.length) {
    return <p className="text-sm text-muted">Sign-in isn't available right now.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {GROK_PROVIDERS.map((provider) => {
        const x = provider.providerId === "grok-x";
        return (
          <button
            key={provider.providerId}
            type="button"
            onClick={() => signIn(provider.providerId, { callbackURL: "/" })}
            className={
              x
                ? "flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-sheet px-4 text-base font-semibold text-ink hover:bg-sand"
                : "flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-ink px-4 text-base font-semibold text-lime hover:opacity-90"
            }
          >
            {x ? <XMark /> : <GoogleMark />}
            Continue with {provider.label}
          </button>
        );
      })}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1H12v2.9h5.35c-.5 2.2-2.3 3.7-5.35 3.7A6.1 6.1 0 1 1 12 5.9c1.5 0 2.9.6 3.9 1.5l2.1-2.1A8.9 8.9 0 0 0 12 3a9 9 0 1 0 0 18c5.2 0 8.7-3.6 8.7-8.7 0-.6 0-1.2-.15-1.2Z"
      />
    </svg>
  );
}

function XMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M14.7 10.3 22 2h-2.2l-6.3 7.2L8.2 2H2l7.7 11L2 22h2.2l6.8-7.8L15.4 22H22l-7.3-11.7Zm-2.4 2.8-.8-1.1L5 3.5h2.7l5 7.2.8 1.1 6.5 9.2h-2.7l-5.5-7.9Z"
      />
    </svg>
  );
}
