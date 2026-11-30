"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Info, Save } from "lucide-react";
import type { Application } from "../lib/applications/schema";
import type { DraftAnswer, DraftData } from "../lib/drafts/schema";
import { Input } from "./ui/input";
import { MappedInput } from "./ui/MappedInput";
import { Alert, AlertDescription } from "./ui/alert";
import styles from "./DraftForm.module.css";
import formStyles from "../(dashboard)/applications/[id]/form.module.css";

const savedTime = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC", timeZoneName: "short",
});
const answerKey = (fieldId: string, type: string) => `${type}:${fieldId}`;

export default function DraftForm({ application }: { application: Application }) {
  const endpoint = `/api/applications/${application.id}/draft`;
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DraftData | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [readOnly, setReadOnly] = useState(false);
  const [readOnlyMessage, setReadOnlyMessage] = useState("This application is closed. Your saved draft is read-only.");
  const [status, setStatus] = useState<"saved" | "unsaved" | "saving" | "error">("saved");
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const dirty = useRef(new Map<string, { answer: DraftAnswer; revision: number }>());
  const invalid = useRef(new Set<string>());
  const revision = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error_description || "Your draft could not be loaded.");
      if (signal?.aborted) return;
      const next: DraftData = body;
      setData(next);
      setValues(Object.fromEntries(next.answers.map(answer => [answerKey(answer.fieldId, answer.type), answer.value === null ? "" : String(answer.value)])));
      setReadOnly(next.readOnly);
      setReadOnlyMessage(next.draft.status === "submitted" ? "This application has been submitted. View the application overview for submission options." : "This application is closed. Your saved draft is read-only.");
      setSavedAt(next.draft.updatedAt);
      setStatus("saved");
    } catch (failure) {
      if (!signal?.aborted) setError(failure instanceof Error ? failure.message : "Your draft could not be loaded.");
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [endpoint]);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal);
    return () => { mounted.current = false; controller.abort(); clearTimeout(timer.current); };
  }, [load]);

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    if (inFlight.current) return inFlight.current;
    const save = async () => {
      try {
        do {
          if (invalid.current.size) throw new Error("Enter a valid number before saving your draft.");
          const batch = new Map(dirty.current);
          if (mounted.current) setStatus("saving");
          const response = await fetch(endpoint, {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answers: Array.from(batch.values(), item => item.answer) }),
          });
          const body = await response.json();
          if (!response.ok) {
            if (mounted.current && [401, 403, 404].includes(response.status)) {
              setReadOnly(true);
              setReadOnlyMessage(body.error_description || "Draft editing is unavailable.");
            }
            throw new Error(body.error_description || "Your changes could not be saved. Please try again.");
          }
          for (const [key, item] of batch) {
            if (dirty.current.get(key)?.revision === item.revision) dirty.current.delete(key);
          }
          if (mounted.current) setSavedAt(body.savedAt);
        } while (dirty.current.size || invalid.current.size);
        if (mounted.current) { setStatus("saved"); setError(""); }
        return true;
      } catch (failure) {
        if (mounted.current) {
          setStatus("error");
          setError(failure instanceof Error ? failure.message : "Your changes could not be saved. Please try again.");
        }
        return false;
      }
    };
    const pending = save().finally(() => { inFlight.current = null; });
    inFlight.current = pending;
    return pending;
  }, [endpoint]);

  useEffect(() => {
    const unsaved = () => dirty.current.size > 0 || invalid.current.size > 0 || Boolean(inFlight.current);
    function unload(event: BeforeUnloadEvent) {
      if (!readOnly && unsaved()) { event.preventDefault(); event.returnValue = ""; }
    }
    function navigate(event: MouseEvent) {
      if (readOnly || !unsaved() || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href);
      if (!["http:", "https:"].includes(url.protocol) || (url.pathname === location.pathname && url.search === location.search && url.origin === location.origin)) return;
      // Run before the navigation controller captures the outgoing page. Once
      // saved, replay the link so Next and the loading bar use their normal flow.
      event.preventDefault();
      event.stopImmediatePropagation();
      void flush().then(saved => { if (saved && anchor.isConnected) anchor.click(); });
    }
    function submit(event: SubmitEvent) {
      const form = event.target;
      if (readOnly || !unsaved() || !(form instanceof HTMLFormElement) || form.hasAttribute("data-draft-editor")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const submitter = event.submitter;
      void flush().then(saved => {
        if (saved && form.isConnected) form.requestSubmit(submitter?.isConnected ? submitter : undefined);
      });
    }
    window.addEventListener("beforeunload", unload);
    window.addEventListener("submit", submit, true);
    window.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", unload); window.removeEventListener("click", navigate, true); window.removeEventListener("submit", submit, true); };
  }, [flush, readOnly]);

  return (
    <div data-page-loading={loading ? "true" : undefined} aria-busy={loading}>
      {loading ? <p className={styles.hint}>Loading your draft…</p> : data && (
        <form data-draft-editor className={styles.form} noValidate aria-busy={status === "saving"} onSubmit={event => { event.preventDefault(); if (!readOnly) void flush(); }}>
          {readOnly && <p className={styles.hint}>{readOnlyMessage}</p>}
          {application.questions.map(question => {
            const key = answerKey(question.id, question.type);
            const inputId = `question-${encodeURIComponent(question.id)}`;
            const updateValue = (value: string, badInput = false) => {
              setValues(current => ({ ...current, [key]: value }));
              const number = value === "" ? null : Number(value);
              if (question.type === "number" && (badInput || number !== null && !Number.isFinite(number))) {
                invalid.current.add(key);
                dirty.current.delete(key);
              } else {
                invalid.current.delete(key);
                const answer: DraftAnswer = question.type === "text"
                  ? { fieldId: question.id, type: "text", value }
                  : { fieldId: question.id, type: "number", value: number };
                dirty.current.set(key, { answer, revision: ++revision.current });
              }
              setStatus("unsaved"); setError("");
              clearTimeout(timer.current);
              timer.current = setTimeout(() => { void flush(); }, 800);
            };
            return (
              <div key={key} className={styles.field}>
                <label className={styles.label} htmlFor={inputId}>{question.title}{question.required && <span aria-hidden="true"> *</span>}</label>
                {question.description && <p id={`${inputId}-description`} className={styles.hint}>{question.description}</p>}
                {question.component === "MappedInput" ? (
                  <MappedInput
                    id={inputId} name={question.id}
                    aria-describedby={[question.description && `${inputId}-description`, question.extra && `${inputId}-extra`].filter(Boolean).join(" ") || undefined}
                    aria-required={question.required || undefined} readOnly={readOnly} value={values[key] ?? ""}
                    aria-invalid={invalid.current.has(key) || undefined}
                    endpoint={`/api/applications/${application.id}/places/${encodeURIComponent(question.id)}`}
                    onValueChange={updateValue} />
                ) : (
                  <Input
                    id={inputId} name={question.id}
                    aria-describedby={[question.description && `${inputId}-description`, question.extra && `${inputId}-extra`].filter(Boolean).join(" ") || undefined}
                    aria-required={question.required || undefined} readOnly={readOnly} value={values[key] ?? ""}
                    aria-invalid={invalid.current.has(key) || undefined}
                    type={question.type} step={question.type === "number" ? "any" : undefined}
                    onChange={event => updateValue(event.currentTarget.value, event.currentTarget.validity.badInput)} />
                )}
                {question.extra && <p id={`${inputId}-extra`} className={styles.hint}>{question.extra}</p>}
              </div>
            );
          })}
          <div className={styles.actions}>
            {!readOnly && <button type="submit" className={formStyles.button} disabled={status === "saving"}><Save size={16} aria-hidden="true" />Save draft</button>}
            <p className={styles.saveStatus} role="status" aria-live="polite">
              {status === "saving" ? "Saving…" : status === "unsaved" ? "Unsaved changes" : status === "error" ? "Not saved" : savedAt ? `Saved at ${savedTime.format(new Date(savedAt))}` : "Draft created"}
            </p>
          </div>
          <Alert>
            <Info aria-hidden="true" />
            <AlertDescription>
              {data.draft.status === "submitted" ? <>Your application has been submitted. Return to the <Link href={`/applications/${application.id}`}>application overview</Link> to view submission options.</> : <>Saving a draft does not submit your application. Return to the <Link href={`/applications/${application.id}`}>application overview</Link> to confirm submission.</>}
            </AlertDescription>
          </Alert>
        </form>
      )}
      {error && <div className={styles.error} role="alert"><p>{error}</p>{!data && !loading && <button type="button" className={`${formStyles.button} ${formStyles.secondary}`} onClick={() => { void load(); }}>Retry loading draft</button>}</div>}
    </div>
  );
}
