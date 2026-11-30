import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ClipboardList, Star } from "lucide-react";
import { listAvailableApplications } from "../../lib/applications/store";
import { formatDeadline } from "../../lib/applications/dates";
import styles from "../dashboard.module.css";
import applicationStyles from "./applications.module.css";

export const metadata: Metadata = { title: "Applications | MyBISZMUN" };
const categoryIcons = { form: ClipboardList, star: Star };

export default async function Applications() {
  await connection();
  const applications = await listAvailableApplications();
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>Applications</h1>
        <p className={styles.description}>Keep track of your conference applications.</p>
      </header>
      {applications.length ? (
        <ul className={applicationStyles.list} aria-label="Available applications">
          {applications.map((application) => {
            const Icon = categoryIcons[application.categoryInfo.icon];
            return (
              <li key={application.id}>
                <Link href={`/applications/${application.id}`} className={applicationStyles.card} aria-labelledby={`application-${application.id}`}>
                  <span className={applicationStyles.icon} title={application.categoryInfo.label}>
                    <Icon size={23} aria-hidden="true" />
                    <span className={applicationStyles.visuallyHidden}>{application.categoryInfo.label}</span>
                  </span>
                  <div className={applicationStyles.summary}>
                    <h2 id={`application-${application.id}`} className={applicationStyles.title}>{application.title}</h2>
                    <p className={applicationStyles.brief}>{application.brief}</p>
                  </div>
                  <p className={applicationStyles.deadline}>
                    Complete by <time dateTime={new Date(application.close * 1000).toISOString()}>{formatDeadline(application.close)}</time>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className={applicationStyles.empty}>No applications are open right now.</p>}
    </>
  );
}
