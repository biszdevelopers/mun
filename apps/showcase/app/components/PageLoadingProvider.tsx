"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type PageLoadingContextValue = {
  beginLoading: () => () => void;
  isPageLoading: boolean;
};

const PageLoadingContext = createContext<PageLoadingContextValue | null>(null);

export default function PageLoadingProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [pendingCount, setPendingCount] = useState(0);

  const beginLoading = useCallback(() => {
    let finished = false;
    setPendingCount((count) => count + 1);

    return () => {
      if (finished) return;
      finished = true;
      setPendingCount((count) => Math.max(0, count - 1));
    };
  }, []);

  const value = useMemo(
    () => ({ beginLoading, isPageLoading: pendingCount > 0 }),
    [beginLoading, pendingCount],
  );

  return (
    <PageLoadingContext.Provider value={value}>
      {children}
    </PageLoadingContext.Provider>
  );
}

export function usePageLoading() {
  const context = useContext(PageLoadingContext);
  if (!context) {
    throw new Error("usePageLoading must be used within PageLoadingProvider");
  }
  return context;
}
