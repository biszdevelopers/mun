import type { ComponentProps } from "react";
import inputStyles from "./input.module.css";
import styles from "./question-inputs.module.css";

export function Textarea({ className = "", maxLength, value, ...props }: ComponentProps<"textarea">) {
  const remaining = maxLength === undefined ? undefined : maxLength - String(value ?? props.defaultValue ?? "").length;
  const textarea = <textarea rows={6} className={`${inputStyles.input} ${styles.textarea} ${remaining === undefined ? "" : inputStyles.textareaWithCounter} ${className}`} maxLength={maxLength} value={value} {...props} />;
  return remaining === undefined ? textarea : (
    <div className={inputStyles.counterRoot}>
      {textarea}
      <span className={`${inputStyles.counter} ${inputStyles.textareaCounter}`} title={`${remaining} characters remaining`} data-over-limit={remaining < 0}>{remaining}</span>
    </div>
  );
}
