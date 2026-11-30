import type { ReactNode } from "react";
import BottomBar from "../components/BottomBar";
import Topnav from "../components/Topnav";
import DashboardNavigation from "../components/DashboardNavigation";
import containerStyles from "../container.module.css";
import { currentSession } from "../lib/auth/current-session";
import styles from "./dashboard.module.css";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await currentSession();
  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <Topnav user={session?.user} />
      <div className={`${containerStyles.container} ${styles.workspace}`} data-page-reveal>
        <DashboardNavigation />
        <main id="main-content" className={styles.main}>{children}</main>
      </div>
      <div data-page-reveal><BottomBar /></div>
    </div>
  );
}
