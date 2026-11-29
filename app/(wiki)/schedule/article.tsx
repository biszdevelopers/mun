import WikiArticle, { type ArticleMetadata } from "../WikiArticle";
import Timeline, { type TimelineEntry } from "./Timeline";
import styles from "./schedule.module.css";

export const articleMetadata = {
  title: "Schedule",
  category: { title: "Conference" },
} satisfies ArticleMetadata;

const months = [
  {
    id: "november-2026",
    title: "November 2026",
    entries: [
      {
        date: "2026-11-30",
        label: "Nov 30",
        title: "Form 1 opens",
        href: "/registration",
      },
      {
        date: "2026-11-30",
        label: "Nov 30",
        title: "Chair applications open",
        href: "/registration",
      },
    ],
  },
  {
    id: "december-2026",
    title: "December 2026",
    entries: [
      {
        date: "2026-12-18",
        label: "Dec 18",
        title: "Chair application deadline",
      },
      {
        date: "2026-12-27",
        label: "Dec 27",
        title: "Form 1 due",
      },
    ],
  },
  {
    id: "january-2027",
    title: "January 2027",
    entries: [
      {
        date: "2027-01-04",
        label: "Jan 4",
        title: "Form 2 is open",
        href: "/registration",
      },
      { date: "2027-01-11", label: "Jan 11", title: "Form 2 due" },
      { date: "2027-01-15", label: "Jan 15", title: "Payments due" },
    ],
  },
] satisfies { id: string; title: string; entries: TimelineEntry[] }[];

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      {months.map((month) => (
        <section
          key={month.id}
          className={styles.month}
          aria-labelledby={month.id}
        >
          <h2 id={month.id}>{month.title}</h2>
          <Timeline entries={month.entries} />
        </section>
      ))}
    </WikiArticle>
  );
}
