import type { Metadata } from "next";
import FormsList from "../FormsList";

export const metadata: Metadata = { title: "Registration | MyBISZMUN" };

export default function Registration() {
  return <FormsList type="registration" />;
}
