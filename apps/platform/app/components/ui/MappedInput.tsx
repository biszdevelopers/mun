"use client";

import { useEffect, useId, useState, type ComponentProps } from "react";
import { Input } from "./input";
import styles from "./MappedInput.module.css";

type Suggestion = { id: string; label: string; name: string; address: string };
type Props = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
  endpoint: string;
};

export function MappedInput({ value, onValueChange, endpoint, readOnly, disabled, ...props }: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState("Type to search for a location.");
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string>();
  const visible = open && !readOnly && !disabled;

  useEffect(() => {
    setSuggestions([]);
    setActive(-1);
    setError(false);
    if (!visible || !value.trim() || value === selected) {
      setStatus("Type to search for a location.");
      return;
    }
    setStatus("Searching…");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: value.trim() }), signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error_description || "Location search is unavailable. You can enter the location manually.");
        if (controller.signal.aborted) return;
        setSuggestions(body.suggestions);
        setStatus(body.suggestions.length ? "" : "No locations found. You can enter the location manually.");
      } catch (failure) {
        if (controller.signal.aborted) return;
        setError(true);
        setStatus(failure instanceof Error ? failure.message : "Location search is unavailable. You can enter the location manually.");
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [endpoint, value, visible, selected]);

  function choose(suggestion: Suggestion) {
    setSelected(suggestion.label);
    onValueChange(suggestion.label);
    setOpen(false);
  }

  return (
    <div className={styles.root}>
      <Input {...props} type="text" value={value} readOnly={readOnly} disabled={disabled}
        autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={visible}
        aria-controls={listId} aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={event => { setSelected(undefined); setOpen(true); onValueChange(event.currentTarget.value); }}
        onKeyDown={event => {
          if (!visible || event.nativeEvent.isComposing) return;
          if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestions.length) {
            event.preventDefault();
            const next = event.key === "ArrowDown" ? (active + 1) % suggestions.length : (active <= 0 ? suggestions.length - 1 : active - 1);
            setActive(next);
            document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (active >= 0 && suggestions[active]) choose(suggestions[active]);
          }
        }} />
      <div className={styles.popup} data-open={visible}>
        {status && <p className={`${styles.message} ${error ? styles.error : ""}`} role="status">{status}</p>}
        <ul id={listId} role="listbox" aria-label="Location suggestions" className={styles.list}>
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}
              className={styles.option} onPointerDown={event => event.preventDefault()}
              onPointerMove={() => setActive(index)} onClick={() => choose(suggestion)}>
              <span className={styles.name}>{suggestion.name}</span>
              {suggestion.address && <span className={styles.address}>{suggestion.address}</span>}
            </li>
          ))}
        </ul>
        {suggestions.length > 0 && <div className={styles.attribution} translate="no">Google Maps</div>}
      </div>
    </div>
  );
}
