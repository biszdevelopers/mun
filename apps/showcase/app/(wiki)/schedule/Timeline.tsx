import Link from "next/link";
import styles from "./schedule.module.css";

export type TimelineEntry = {
  date: string;
  label: string;
  title: string;
  href?: string;
  note?: string;
};

export default function Timeline({
  entries,
}: {
  entries: readonly TimelineEntry[];
}) {
  return (
    <ol className={styles.timeline}>
      {entries.map((entry) => (
        <li key={`${entry.date}-${entry.title}`} className={styles.event}>
          <time dateTime={entry.date} className={styles.date}>
            {entry.label}
          </time>
          <div>
            <strong className={styles.eventTitle}>
              {entry.href ? (
                <Link href={entry.href}>{entry.title}</Link>
              ) : (
                entry.title
              )}
            </strong>
            {entry.note && <p className={styles.note}>{entry.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
