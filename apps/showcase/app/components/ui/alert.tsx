// Adapted from shadcn/ui's MIT-licensed Alert with the platform's theme tokens.
// https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/new-york-v4/ui/alert.tsx
import type { ComponentProps } from "react";
import styles from "./alert.module.css";

function Alert({ className = "", ...props }: ComponentProps<"div">) {
  return <div data-slot="alert" role="alert" className={`${styles.alert} ${className}`} {...props} />;
}

function AlertTitle({ className = "", ...props }: ComponentProps<"div">) {
  return <div data-slot="alert-title" className={`${styles.title} ${className}`} {...props} />;
}

function AlertDescription({ className = "", ...props }: ComponentProps<"div">) {
  return <div data-slot="alert-description" className={`${styles.description} ${className}`} {...props} />;
}

export { Alert, AlertTitle, AlertDescription };
