"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import styles from "./AsyncButton.module.css";

type Props = ComponentProps<"button"> & { pending?: boolean };

export function AsyncButton({ pending, disabled, children, className = "", type = "button", ref, ...props }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const [navigating, setNavigating] = useState(false);
  useImperativeHandle(ref, () => button.current!, []);

  useEffect(() => {
    if (pending !== undefined || type !== "submit") return;
    const form = button.current?.form;
    if (!form) return;
    let mounted = true;
    function submitted(event: SubmitEvent) {
      if (event.submitter && event.submitter !== button.current) return;
      queueMicrotask(() => { if (mounted && !event.defaultPrevented) setNavigating(true); });
    }
    const reset = () => setNavigating(false);
    form.addEventListener("submit", submitted);
    window.addEventListener("pageshow", reset);
    return () => { mounted = false; form.removeEventListener("submit", submitted); window.removeEventListener("pageshow", reset); };
  }, [pending, type]);

  const busy = pending ?? navigating;
  return (
    <button {...props} ref={button} type={type} disabled={disabled || busy} aria-busy={busy || undefined}
      className={`${styles.button} ${className}`} data-pending={busy}>
      <span className={styles.content}>{children}</span>
      {busy && <LoaderCircle size={16} aria-hidden="true" className={styles.spinner} data-slot="button-spinner" />}
    </button>
  );
}
