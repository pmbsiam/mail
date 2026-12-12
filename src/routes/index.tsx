import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { BootScreen } from "@/components/mail/chrome";
import { MailApp } from "@/components/mail/mail-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [ready, setReady] = useState(false);
  const { user, isPending } = useCurrentUserState();
  useEffect(() => setReady(true), []);
  if (!ready || isPending) return <BootScreen />;
  if (!user) return <RedirectToSignIn />;
  return <MailApp user={user} />;
}
