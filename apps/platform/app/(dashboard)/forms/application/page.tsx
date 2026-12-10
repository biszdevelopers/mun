import type { Metadata } from "next";
import FormsList from "../FormsList";

export const metadata: Metadata = { title: "Application | MyBISZMUN" };

export default function Application() {
  return <FormsList type="application" />;
}
