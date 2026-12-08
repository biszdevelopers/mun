"use client";

import { useEffect } from "react";
import { APIError } from "@basis/schema/api";
import BasisErrorPage from "./components/BasisErrorPage";

const envelope = new APIError(
  "internal_server_error",
  "An unexpected error occurred. Please try again later.",
  500,
).toJSON();

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <>
      <BasisErrorPage error={envelope} />
      <button
        onClick={reset}
        style={{
          position: "fixed", right: 24, bottom: 24, padding: "10px 16px", border: 0,
          borderRadius: 8, cursor: "pointer", background: "var(--color-primary)",
          color: "white", font: "inherit",
        }}
      >
        Try again
      </button>
    </>
  );
}
