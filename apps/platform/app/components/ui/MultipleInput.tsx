"use client";

import { useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "./input";
import { AsyncButton } from "./AsyncButton";
import styles from "./question-inputs.module.css";

type Props = { id: string; label: string; value: string[]; onValueChange: (value: string[]) => void; readOnly?: boolean; disabled?: boolean; maxLength?: number; describedBy?: string; invalid?: boolean };

export function MultipleInput({ id, label, value, onValueChange, readOnly, disabled, maxLength, describedBy, invalid }: Props) {
  const blocked = readOnly || disabled;
  const keys = useRef([0]);
  const nextKey = useRef(1);
  const rows = value.length ? value : [""];
  while (keys.current.length < rows.length) keys.current.push(nextKey.current++);
  return (
    <div className={styles.multiple}>
      {rows.map((entry, index) => (
        <div className={styles.row} key={keys.current[index]}>
          <div className={styles.entry}>
            <Input id={index === 0 ? id : `${id}-${keys.current[index]}`} aria-label={`${label}, entry ${index + 1}`} aria-describedby={describedBy}
              value={entry} readOnly={readOnly} disabled={blocked} maxLength={maxLength} aria-invalid={invalid || undefined}
              onChange={event => onValueChange(rows.map((value, current) => current === index ? event.currentTarget.value : value))} />
          </div>
          {!blocked && <AsyncButton className={styles.remove} aria-label={`Remove ${label}, entry ${index + 1}`} onClick={() => {
            keys.current.splice(index, 1);
            onValueChange(rows.filter((_, current) => current !== index));
          }}><Trash2 size={18} aria-hidden="true" /></AsyncButton>}
        </div>
      ))}
      {!blocked && <AsyncButton className={styles.add} onClick={() => onValueChange([...rows, ""])}><Plus size={16} aria-hidden="true" />Add new</AsyncButton>}
    </div>
  );
}
