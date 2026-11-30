import forms from "../../../../../forms.snapshot.json" with { type: "json" };
import { formCatalogSchema, type FormCatalog } from "./schema";

export const FORM_ONE_ID = "e3296e5c-327b-4e08-bb66-c60eabed55b8";
export const CHAIR_FORM_ID = "328854b7-295d-4c41-84d4-5819ebf17dbb";

export function createDemoForms(): FormCatalog {
  return formCatalogSchema.parse(structuredClone(forms));
}
