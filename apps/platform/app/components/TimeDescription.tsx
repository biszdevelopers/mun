"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { formatDeadline, formatTimeDelta } from "../lib/applications/dates";
import styles from "./TimeDescription.module.css";

export default function TimeDescription({ seconds }: { seconds: number }) {
  const [label, setLabel] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();

  useEffect(() => {
    setLabel(formatDeadline(seconds));
    return () => clearTimeout(closeTimer.current);
  }, [seconds]);

  const dateTime = new Date(seconds * 1000).toISOString();

  function show() {
    if (!label) return;
    clearTimeout(closeTimer.current);
    setNow(Date.now());
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      clearInterval(interval);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const anchor = trigger.current!.getBoundingClientRect();
      const box = panel.current!.getBoundingClientRect();
      setPosition({
        left: Math.max(16, Math.min(anchor.left, window.innerWidth - box.width - 16)),
        top: anchor.bottom + box.height + 8 <= window.innerHeight - 16
          ? anchor.bottom + 8 : Math.max(16, anchor.top - box.height - 8),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, seconds]);

  return (
    <div ref={root} className={styles.root}
      onPointerEnter={show}
      onPointerLeave={() => {
        closeTimer.current = setTimeout(() => {
          if (!root.current?.contains(document.activeElement)) setOpen(false);
        }, 150);
      }}
      onFocus={show}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button ref={trigger} type="button" className={styles.trigger}
        aria-label={`Time details: ${label ?? "Loading local time…"}`} aria-expanded={open}
        aria-describedby={open ? `${id}-details` : undefined} disabled={!label} onClick={show}>
        <CalendarDays size={16} aria-hidden="true" />
        <time dateTime={dateTime}>{label ?? "Loading local time…"}</time>
      </button>
      {open && (
        <div ref={panel} id={`${id}-details`} className={styles.panel} style={position}
          role="tooltip">
          {formatTimeDelta(seconds, now)}
        </div>
      )}
    </div>
  );
}
