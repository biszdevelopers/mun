import type { Metadata } from "next";
import Link from "next/link";
import { Info, LogIn } from "lucide-react";
import { currentSession } from "../../lib/auth/current-session";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { AsyncButton } from "../../components/ui/AsyncButton";
import styles from "../dashboard.module.css";
import formStyles from "../applications/[id]/form.module.css";
import statusStyles from "./status.module.css";

export const metadata: Metadata = { title: "Status | MyBISZMUN" };

export default async function Status() {
  const session = await currentSession();
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>Status</h1>
        <p className={styles.description}>View the results of your BISZMUN applications.</p>
      </header>
      <Alert>
        <Info aria-hidden="true" />
        <AlertTitle>Login access is limited</AlertTitle>
        <AlertDescription>
          Login is not yet open to all users. If you have an application to complete, please <Link href="/applications">fill it in and submit it</Link> regardless of whether you can log in yet.
        </AlertDescription>
      </Alert>
      <section className={statusStyles.content} aria-label="Application results">
        {session ? (
          <p className={styles.description}>Application results will appear here when this section is available.</p>
        ) : (
          <>
            <p className={styles.description}>Sign in to view your application results.</p>
            <form action="/api/auth/login" method="get" className={statusStyles.signIn}>
              <AsyncButton type="submit" className={formStyles.button}><LogIn size={16} aria-hidden="true" />Sign in</AsyncButton>
            </form>
          </>
        )}
      </section>
    </>
  );
}
