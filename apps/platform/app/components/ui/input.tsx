import type { ComponentProps } from "react";
import styles from "./input.module.css";

export function Input({ className = "", maxLength, value, ...props }: ComponentProps<"input">) {
  const remaining = maxLength === undefined ? undefined : maxLength - String(value ?? props.defaultValue ?? "").length;
  const input = <input data-slot="input" className={`${styles.input} ${remaining === undefined ? "" : styles.withCounter} ${className}`} maxLength={maxLength} value={value} {...props} />;
  return remaining === undefined ? input : (
    <div className={styles.counterRoot}>
      {input}
      <span className={styles.counter} title={`${remaining} characters remaining`} data-over-limit={remaining < 0}>{remaining}</span>
    </div>
  );
}
