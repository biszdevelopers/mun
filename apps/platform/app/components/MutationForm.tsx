"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePageLoading } from "./PageLoadingProvider";

// Mutations refresh server-rendered state without changing the current URL.
export default function MutationForm({ action, children }: { action: string; children: ReactNode | ((pending: boolean) => ReactNode) }) {
  const router = useRouter();
  const { beginLoading } = usePageLoading();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const finish = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!pending) { finish.current?.(); finish.current = null; }
  }, [pending]);
  useEffect(() => () => { finish.current?.(); }, []);

  return (
    <form action={action} method="post" aria-busy={pending} onSubmit={(event) => {
      event.preventDefault();
      if (finish.current) return;
      const body = new FormData(event.currentTarget);
      setError(undefined);
      finish.current = beginLoading();
      startTransition(async () => {
        try {
          const response = await fetch(action, { method: "POST", body });
          if (!response.ok) throw new Error();
          startTransition(() => router.refresh());
        } catch { setError("Something went wrong. Please try again."); }
      });
    }}>
      {typeof children === "function" ? children(pending) : children}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
