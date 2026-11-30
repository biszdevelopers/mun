"use client";

import { useEffect } from "react";
import type { APIErrorResponse } from "@basis/schema/api";
import { renderErrorPage } from "@basis/schema/error-page";

export default function BasisErrorPage({ error }: { error: APIErrorResponse }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      // React does not execute injected scripts on client navigation. Log the
      // envelope above instead, consistently on initial loads and navigation.
      dangerouslySetInnerHTML={{
        __html: renderErrorPage(error).replace(/<script>[\s\S]*?<\/script>/g, ""),
      }}
    />
  );
}
