import type { Metadata } from "next";
import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import styles from "../dashboard.module.css";

export const metadata: Metadata = { title: "Overview | MyBISZMUN" };

export default function Overview() {
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>Overview</h1>
        <p className={styles.description}>Your BISZMUN workspace at a glance.</p>
      </header>
      <Alert>
        <Info aria-hidden="true" />
        <AlertTitle>MyBISZMUN is still in development</AlertTitle>
        <AlertDescription>For now, you can only fill in basic forms.</AlertDescription>
      </Alert>
    </>
  );
}
