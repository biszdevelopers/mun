"use client";

import { APIError } from "@basis/schema/api";
import BasisErrorPage from "./components/BasisErrorPage";

const error = new APIError(
  "internal_server_error",
  "An unexpected error occurred. Please try again later.",
  500,
).toJSON();

export default function ErrorPage() {
  return <BasisErrorPage error={error} />;
}
