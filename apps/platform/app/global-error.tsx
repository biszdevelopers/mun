"use client";

import ErrorPage from "./error";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <head>
        <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate" />
        <meta name="referrer" content="no-referrer" />
      </head>
      <body>
        <ErrorPage error={error} reset={reset} />
      </body>
    </html>
  );
}
