import { createDemoForms, FORM_ONE_ID } from "../app/lib/applications/demo";

// Keep storage and auth scenarios independent of changes to the live demo questions.
export function createDraftTestForms() {
  const forms = createDemoForms();
  forms[FORM_ONE_ID].questions = [
    { id: "full-name", title: "Full name", type: "text", required: true },
    { id: "email", title: "Email address", type: "text", required: true },
    { id: "grade", title: "Grade", type: "number", required: false },
  ];
  return forms;
}
