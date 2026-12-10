import Link from "next/link";
import type { Application } from "@/app/lib/applications/schema";
import { connection } from "next/server";
import { ClipboardList, Clock, Star, Info } from "lucide-react";
import { listAvailableApplications } from "../../lib/applications/store";
import TimeDescription from "../../components/TimeDescription";
import { Alert, AlertDescription } from "../../components/ui/alert";
import styles from "../dashboard.module.css";
import applicationStyles from "./forms.module.css";

const typeIcons = { form: ClipboardList, star: Star };

export default async function FormsList({ type }: { type: Application["type"] }) {
  const label = type === "registration" ? "Registration" : "Application";
  await connection();
  const applications = await listAvailableApplications(type);
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{label}</h1>
        <p className={styles.description}>Keep track of your conference {type === "registration" ? "registrations" : "applications"}.</p>
      </header>
      {type === "registration" && <Alert className={applicationStyles.timezoneNotice}>
        <Info aria-hidden="true" />
        <AlertDescription>Review-based forms (such as chair applications) have been moved to a <Link href="/forms/application">designated application section</Link>.</AlertDescription>
      </Alert>}
      <Alert className={applicationStyles.timezoneNotice}>
        <Clock aria-hidden="true" />
        <AlertDescription>All times are shown in your local timezone.</AlertDescription>
      </Alert>
      {applications.length ? (
        <ul className={applicationStyles.list} aria-label={`Available ${type} forms`}>
          {applications.map((application) => {
            const Icon = typeIcons[application.typeInfo.icon];
            return (
              <li key={application.id} className={applicationStyles.card}>
                <span className={applicationStyles.icon} title={application.typeInfo.label}>
                  <Icon size={23} aria-hidden="true" />
                  <span className={applicationStyles.visuallyHidden}>{application.typeInfo.label}</span>
                </span>
                <div className={applicationStyles.summary}>
                  <h2 id={`application-${application.id}`} className={applicationStyles.title}>
                    <Link href={`/forms/${application.id}`} className={applicationStyles.cardLink}>{application.title}</Link>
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
      ) : <p className={applicationStyles.empty}>No {type === "registration" ? "registrations" : "applications"} are open right now.</p>}
    </>
  );
}
