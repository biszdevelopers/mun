import type { FormCatalog } from "./schema";

export const FORM_ONE_ID = "e3296e5c-327b-4e08-bb66-c60eabed55b8";
export const CHAIR_FORM_ID = "328854b7-295d-4c41-84d4-5819ebf17dbb";

// A factory lets the demo pass through the same expiring RAM cache as remote data.
export function createDemoForms(): FormCatalog {
  const open = Date.parse("2026-10-31T16:00:00Z") / 1000;
  return {
    [FORM_ONE_ID]: {
      title: "Form 1",
      brief: "Complete your basic participant information.",
      description: "## Basic information\n\nTell us a little about yourself before joining BISZMUN.",
      category: 1,
      open,
      close: Date.parse("2026-12-15T15:59:00Z") / 1000,
      questions: [
        { id: "full-name", type: "text", title: "Full name", required: true },
        { id: "email", type: "text", title: "Email address", required: true },
        { id: "grade", type: "number", title: "Grade", required: false },
      ],
    },
    [CHAIR_FORM_ID]: {
      title: "Chair Application",
      brief: "Apply to serve as a committee chair at BISZMUN.",
      description: "## Become a chair\n\nShare your experience and interest in leading a committee.",
      category: 2,
      open,
      close: Date.parse("2026-12-31T15:59:00Z") / 1000,
      questions: [
        { id: "full-name", type: "text", title: "Full name", required: true },
        { id: "experience", type: "text", title: "Describe your MUN experience", required: true },
        { id: "years-experience", type: "number", title: "Years of MUN experience", required: false },
      ],
    },
  };
}
