import { createFileRoute } from "@tanstack/react-router";
import { Mark } from "@/components/mail/chrome";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="min-h-dvh bg-paper p-6">
      <div className="max-w-2xl mx-auto">
        <Mark />
        <h1 className="mt-4 text-2xl font-bold">Mail</h1>
        <p className="text-sm text-muted">App is loading. If you see this, the crash is fixed.</p>
        <a href="/login" className="mt-4 inline-block text-blue-600">Sign in</a>
      </div>
    </main>
  );
}
