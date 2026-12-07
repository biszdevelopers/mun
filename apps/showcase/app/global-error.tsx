"use client";

import ErrorPage from "./error";

export default function GlobalError() {
  return (
    <html lang="en">
      <head>
        <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate" />
        <meta name="referrer" content="no-referrer" />
      </head>
      <body>
        <ErrorPage />
      </body>
    </html>
  );
}
