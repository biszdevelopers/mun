import type { FormCatalog } from "./schema";

export const FORM_ONE_ID = "e3296e5c-327b-4e08-bb66-c60eabed55b8";
export const CHAIR_FORM_ID = "328854b7-295d-4c41-84d4-5819ebf17dbb";

// A factory lets the demo pass through the same expiring RAM cache as remote data.
export function createDemoForms(): FormCatalog {
  const open = Date.parse("2026-10-31T16:00:00Z") / 1000;
  return {
    [FORM_ONE_ID]: {
      title: "Form 1",
      brief: "Provide your school contact details and delegate numbers.",
      description: "## School and delegation information\n\nProvide your school's contact details and the number of delegates attending each committee.",
      category: 1,
      eligibility: null,
      resubmit: true,
      open,
      close: Date.parse("2026-12-15T15:59:00Z") / 1000,
      questions: [
        {
          id: "school-name", type: "text", title: "School Name", required: true,
          component: "MappedInput",
          placeTypes: ["school", "primary_school", "secondary_school"],
        },
        {
          id: "school-director-email", type: "text", title: "School/Director E-Mail", required: true,
          description: "May enter multiple.",
        },
        {
          id: "delegates-ga-hrc", type: "number", title: "Number of Delegates attending GA/HRC", required: true,
          description: "Enter 0 if none.",
        },
        {
          id: "delegates-ecosoc-dis", type: "number", title: "Number of Delegates attending ECOSOC/DIS", required: true,
          description: "Enter 0 if none.",
        },
        {
          id: "delegates-sc", type: "number", title: "Number of Delegates attending SC", required: true,
          description: "Enter 0 if none.",
        },
      ],
    },
    [CHAIR_FORM_ID]: {
      title: "Chair Application",
      brief: "Apply to serve as a committee chair at BISZMUN.",
      description: "## Become a chair\n\nShare your experience and interest in leading a committee.",
      category: 2,
      eligibility: null,
      resubmit: false,
      open,
      close: Date.parse("2026-12-31T15:59:00Z") / 1000,
      questions: [
        {
          id: "full-name", type: "text", title: "Full name", required: true,
          description: "Enter the name you would like us to use for your application.",
          extra: "Please check the spelling before continuing.",
        },
        {
          id: "experience", type: "text", title: "Describe your MUN experience", required: true,
          description: "Tell us about the conferences and committees you have participated in.",
          extra: "Include any previous chairing experience.",
        },
        {
          id: "years-experience", type: "number", title: "Years of MUN experience", required: false,
          description: "Enter the number of years you have participated in MUN.",
          extra: "Use 0 if this is your first year. Decimals are accepted.",
        },
      ],
    },
  };
}
