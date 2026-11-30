"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { observePageReadiness } from "../lib/page-readiness";
import { usePageLoading } from "./PageLoadingProvider";

export default function PageReadiness({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const [readyPathname, setReadyPathname] = useState<string | null>(null);
  const { beginLoading } = usePageLoading();

  useEffect(() => {
    const finish = beginLoading();
    const stop = observePageReadiness(root.current!, () => {
      setReadyPathname(pathname);
      finish();
    });
    return () => { stop(); finish(); };
  }, [beginLoading, pathname]);

  return (
    <div ref={root} data-page-viewport data-page-loading={readyPathname !== pathname ? "true" : undefined} aria-busy={readyPathname !== pathname}>
      {children}
    </div>
  );
}
