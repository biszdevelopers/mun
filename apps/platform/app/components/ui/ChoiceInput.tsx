"use client";

import styles from "./question-inputs.module.css";

type Props = { id: string; labelId: string; describedBy?: string; options: string[]; multiple: boolean; value: string | string[]; maxSelections?: number; readOnly?: boolean; invalid?: boolean; onValueChange: (value: string | string[]) => void };

export function ChoiceInput({ id, labelId, describedBy, options, multiple, value, maxSelections, readOnly, invalid, onValueChange }: Props) {
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  return (
    <div className={styles.choices} role={multiple ? "group" : "radiogroup"} aria-labelledby={labelId} aria-describedby={describedBy} aria-invalid={invalid || undefined}>
      {options.map((option, index) => {
        const checked = selected.includes(option);
        return (
          <label key={option} className={styles.choice}>
            <input id={index === 0 ? id : `${id}-${index}`} type={multiple ? "checkbox" : "radio"} name={id}
              checked={checked} value={option} aria-invalid={invalid || undefined} disabled={readOnly || multiple && !checked && Boolean(maxSelections && selected.length >= maxSelections)}
              onChange={() => onValueChange(multiple ? checked ? selected.filter(value => value !== option) : [...selected, option] : option)} />
            <span>{option}</span>
          </label>
        );
      })}
    </div>
  );
}
