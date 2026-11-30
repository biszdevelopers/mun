import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ClipboardList, Clock, Star } from "lucide-react";
import { listAvailableApplications } from "../../lib/applications/store";
import TimeDescription from "../../components/TimeDescription";
import { Alert, AlertDescription } from "../../components/ui/alert";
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
      <Alert className={applicationStyles.timezoneNotice}>
        <Clock aria-hidden="true" />
        <AlertDescription>All times are shown in your local timezone.</AlertDescription>
      </Alert>
      {applications.length ? (
        <ul className={applicationStyles.list} aria-label="Available applications">
          {applications.map((application) => {
            const Icon = categoryIcons[application.categoryInfo.icon];
            return (
              <li key={application.id} className={applicationStyles.card}>
                <span className={applicationStyles.icon} title={application.categoryInfo.label}>
                  <Icon size={23} aria-hidden="true" />
                  <span className={applicationStyles.visuallyHidden}>{application.categoryInfo.label}</span>
                </span>
                <div className={applicationStyles.summary}>
                  <h2 id={`application-${application.id}`} className={applicationStyles.title}>
                    <Link href={`/applications/${application.id}`} className={applicationStyles.cardLink}>{application.title}</Link>
                  </h2>
                  <p className={applicationStyles.brief}>{application.brief}</p>
                  <span className={applicationStyles.eligibility}>{application.eligibility === "member" ? "Members · Sign-in required" : "Everyone"}</span>
                </div>
                <div className={applicationStyles.deadline}>
                  <span>Complete by</span><TimeDescription seconds={application.close} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className={applicationStyles.empty}>No applications are open right now.</p>}
    </>
  );
}
