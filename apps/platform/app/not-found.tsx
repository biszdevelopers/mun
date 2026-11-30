import { APIError } from "@basis/schema/api";
import BasisErrorPage from "./components/BasisErrorPage";

export default function NotFound() {
  return (
    <BasisErrorPage
      error={new APIError("not_found", "The requested page could not be found.", 404).toJSON()}
    />
  );
}
