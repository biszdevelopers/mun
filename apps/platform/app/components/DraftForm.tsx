"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Save } from "lucide-react";
import type { Application } from "../lib/applications/schema";
import type { DraftAnswer, DraftData } from "../lib/drafts/schema";
import { formSubmissionSchema, questionValueSchema } from "../lib/applications/validation";
import SubmitApplication from "./SubmitApplication";
import { Input } from "./ui/input";
import { MappedInput } from "./ui/MappedInput";
import { MultipleInput } from "./ui/MultipleInput";
import { ChoiceInput } from "./ui/ChoiceInput";
import { Textarea } from "./ui/textarea";
import { AsyncButton } from "./ui/AsyncButton";
import styles from "./DraftForm.module.css";
import formStyles from "../(dashboard)/applications/[id]/form.module.css";

const savedTime = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const answerKey = (fieldId: string, type: string) => `${type}:${fieldId}`;

export default function DraftForm({ application }: { application: Application }) {
  const endpoint = `/api/applications/${application.id}/draft`;
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DraftData | null>(null);
  const [values, setValues] = useState<Record<string, string | string[]>>({});
  const [readOnly, setReadOnly] = useState(false);
  const [readOnlyMessage, setReadOnlyMessage] = useState("This application is closed. Your saved draft is read-only.");
  const [status, setStatus] = useState<"saved" | "unsaved" | "saving" | "error">("saved");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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
      setValues(Object.fromEntries(next.answers.map(answer => [answerKey(answer.fieldId, answer.type), Array.isArray(answer.value) ? answer.value : answer.value === null ? "" : String(answer.value)])));
      setReadOnly(next.readOnly);
      setReadOnlyMessage(next.draft.status === "submitted" ? "This application has been submitted. View the application overview for submission options." : "This application is closed. Your saved draft is read-only.");
      setSavedAt(next.draft.updatedAt);
      setStatus("saved");
    } catch (failure) {
      if (!signal?.aborted) setError(failure instanceof Error ? failure.message : "Your draft could not be loaded.");
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [endpoint]);

  function validateSubmission() {
    const result = formSubmissionSchema(application.questions).safeParse(values);
    const errors: Record<string, string> = {};
    if (!result.success) for (const issue of result.error.issues) errors[String(issue.path[0])] ??= issue.message;
    for (const key of invalid.current) errors[key] = "Enter a valid number.";
    setFieldErrors(errors);
    const first = application.questions.find(question => errors[answerKey(question.id, question.type)]);
    if (first) requestAnimationFrame(() => {
      const input = document.getElementById(`question-${encodeURIComponent(first.id)}`);
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    });
    return !first;
  }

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
            const updateValue = (value: string | string[], badInput = false) => {
              setValues(current => ({ ...current, [key]: value }));
              const number = value === "" ? null : Number(value);
              if (question.type === "number" && (badInput || number !== null && !Number.isFinite(number))) {
                invalid.current.add(key);
                dirty.current.delete(key);
              } else {
                invalid.current.delete(key);
                const answer = { fieldId: question.id, type: question.type, value: question.type === "number" ? number : value } as DraftAnswer;
                dirty.current.set(key, { answer, revision: ++revision.current });
              }
              setStatus("unsaved"); setError("");
              setFieldErrors(current => {
                if (!current[key]) return current;
                const result = questionValueSchema(question, true).safeParse(value);
                const next = { ...current };
                if (badInput) next[key] = "Enter a valid number.";
                else if (result.success) delete next[key];
                else next[key] = result.error.issues[0].message;
                return next;
              });
              clearTimeout(timer.current);
              timer.current = setTimeout(() => { void flush(); }, 800);
            };
            const textValue = typeof values[key] === "string" ? values[key] as string : "";
            const listValue = Array.isArray(values[key]) ? values[key] as string[] : [];
            const fieldError = fieldErrors[key];
            const describedBy = [question.description && `${inputId}-description`, question.extra && `${inputId}-extra`, fieldError && `${inputId}-error`].filter(Boolean).join(" ") || undefined;
            const commonProps = { id: inputId, name: question.id, "aria-describedby": describedBy,
              "aria-required": question.required || undefined, readOnly, disabled: readOnly, value: textValue, maxLength: question.maxLength,
              "aria-invalid": Boolean(fieldError) || invalid.current.has(key) || undefined };
            return (
              <div key={key} className={styles.field}>
                {["multiple", "radio", "multiselect"].includes(question.type)
                  ? <span id={`${inputId}-label`} className={styles.label}>{question.title}{question.required && <span className={styles.required} aria-hidden="true"> *</span>}</span>
                  : <label id={`${inputId}-label`} className={styles.label} htmlFor={inputId}>{question.title}{question.required && <span className={styles.required} aria-hidden="true"> *</span>}</label>}
                {question.description && <p id={`${inputId}-description`} className={styles.hint}>{question.description}</p>}
                {question.type === "multiple" ? (
                  <MultipleInput id={inputId} label={question.title} describedBy={describedBy} value={listValue} readOnly={readOnly} maxLength={question.maxLength} invalid={Boolean(fieldError)} onValueChange={updateValue} />
                ) : question.type === "radio" || question.type === "multiselect" ? (
                  <ChoiceInput id={inputId} labelId={`${inputId}-label`} describedBy={describedBy} options={question.options!}
                    multiple={question.type === "multiselect"} value={question.type === "multiselect" ? listValue : textValue}
                    maxSelections={question.maxSelections} readOnly={readOnly} invalid={Boolean(fieldError)} onValueChange={updateValue} />
                ) : (
                  <div>
                    {question.component === "MappedInput" ? (
                      <MappedInput {...commonProps} endpoint={`/api/applications/${application.id}/places/${encodeURIComponent(question.id)}`} onValueChange={updateValue} />
                    ) : question.component === "Textarea" ? (
                      <Textarea {...commonProps} onChange={event => updateValue(event.currentTarget.value)} />
                    ) : (
                      <Input {...commonProps} type={question.type} step={question.type === "number" ? "any" : undefined}
                        onChange={event => updateValue(event.currentTarget.value, event.currentTarget.validity.badInput)} />
                    )}
                  </div>
                )}
                {question.extra && <p id={`${inputId}-extra`} className={styles.hint}>{question.extra}</p>}
                {fieldError && <p id={`${inputId}-error`} className={styles.fieldError}>{fieldError}</p>}
              </div>
            );
          })}
          <div className={styles.actions}>
            {!readOnly && <AsyncButton type="submit" className={formStyles.button} pending={status === "saving"}><Save size={16} aria-hidden="true" />Save draft</AsyncButton>}
            {!readOnly && <SubmitApplication id={application.id} resubmit={application.resubmit} beforeOpen={validateSubmission}
              beforeSubmit={async () => {
                if (!validateSubmission()) return false;
                if (!await flush()) throw new Error("Your draft could not be saved. Please try again.");
                return true;
              }} onSubmitted={draft => {
                setData(current => current ? { ...current, draft, readOnly: true } : current);
                setReadOnly(true);
                setReadOnlyMessage("This application has been submitted. Your answers are read-only.");
                setFieldErrors({});
                setSavedAt(draft.updatedAt);
              }} />}
            <p className={`${styles.saveStatus} ${status === "error" ? styles.saveError : ""}`} role="status" aria-live="polite">
              {status === "saving" ? "Saving…" : status === "unsaved" ? "Unsaved changes" : status === "error" ? "Unable to save…" : savedAt ? `Saved at ${savedTime.format(new Date(savedAt))}` : "Draft created"}
            </p>
          </div>
        </form>
      )}
      {!data && error && <div className={styles.error} role="alert"><p>{error}</p>{!loading && <AsyncButton className={`${formStyles.button} ${formStyles.secondary}`} onClick={() => { void load(); }}>Retry loading draft</AsyncButton>}</div>}
    </div>
  );
}
