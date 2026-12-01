"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { usePageLoading } from "./PageLoadingProvider";
import { AsyncButton } from "./ui/AsyncButton";
import type { DraftInfo } from "../lib/drafts/schema";
import formStyles from "../(dashboard)/applications/[id]/form.module.css";
import styles from "./SubmitApplication.module.css";

type Props = { id: string; resubmit: boolean; beforeOpen?: () => boolean; beforeSubmit?: () => Promise<boolean>; onSubmitted?: (draft: DraftInfo) => void };

export default function SubmitApplication({ id, resubmit, beforeOpen, beforeSubmit, onSubmitted }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const router = useRouter();
  const { beginLoading } = usePageLoading();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const finish = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!pending) { finish.current?.(); finish.current = null; }
  }, [pending]);
  useEffect(() => () => { finish.current?.(); }, []);

  function submit() {
    if (finish.current) return;
    setError("");
    finish.current = beginLoading();
    startTransition(async () => {
      try {
        if (beforeSubmit && !await beforeSubmit()) { dialog.current?.close(); return; }
        const response = await fetch(`/api/applications/${id}/submit`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: true }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error_description || "Your application could not be submitted. Please try again.");
        onSubmitted?.(body.draft);
        dialog.current?.close();
        startTransition(() => router.refresh());
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Your application could not be submitted. Please try again.");
      }
    });
  }

  return (
    <>
      <AsyncButton className={`${formStyles.button} ${formStyles.secondary}`} onClick={() => { setError(""); if (!beforeOpen || beforeOpen()) dialog.current?.showModal(); }}>Submit</AsyncButton>
      <dialog ref={dialog} className={styles.dialog} role="alertdialog" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={pending} onCancel={event => { if (pending) event.preventDefault(); }}>
        <h2 id={titleId} className={styles.title}>Submit this application?</h2>
        <p id={descriptionId} className={styles.description}>
          {resubmit ? "You can undo submission and edit again until the deadline." : "You cannot edit your answers after submitting."}
        </p>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <AsyncButton autoFocus disabled={pending} className={`${formStyles.button} ${formStyles.secondary}`} onClick={() => dialog.current?.close()}>No</AsyncButton>
          <AsyncButton pending={pending} className={formStyles.button} onClick={submit}>Yes</AsyncButton>
        </div>
      </dialog>
    </>
  );
}
