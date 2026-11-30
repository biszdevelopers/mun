import { showcaseUrl } from "./site-urls";

export type NavigationLink = {
  label: string;
  href: string;
  external?: boolean;
};
export const footerNavigation: { title: string; links: NavigationLink[] }[] = [
  {
    title: "Conference",
    links: [
      { label: "Theme Details", href: `${showcaseUrl}/theme` },
      { label: "Committee Topics", href: `${showcaseUrl}/theme#committee-topics` },
      { label: "Transportation", href: `${showcaseUrl}/transportation` },
      { label: "Schedule", href: `${showcaseUrl}/schedule` },
      { label: "About BISZMUN", href: `${showcaseUrl}/about` },
      { label: "Contact Us", href: `${showcaseUrl}/contact` },
    ],
  },
  {
    title: "Participate",
    links: [
      { label: "Eligibility", href: "" },
      { label: "Fees", href: "" },
      { label: "Registration", href: `${showcaseUrl}/registration` },
      { label: "MyBISZMUN", href: "/overview" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Participant Handbook", href: "" },
      { label: "Guide", href: "" },
      { label: "Rules", href: "" },
      { label: "FAQs", href: "" },
    ],
  },
];
