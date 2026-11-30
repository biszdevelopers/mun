import Link from "next/link";
import Image from "next/image";
import unEmblem from "../../../../packages/design/assets/un-emblem.svg";
import type { SessionUser } from "../lib/auth/session";
import HeaderActions from "./HeaderActions";
import containerStyles from "../container.module.css";
import styles from "./Topnav.module.css";

export default function Topnav({ user }: { user?: SessionUser }) {
  return (
    <header className={styles.header}>
      <div className={`${containerStyles.container} ${styles.content}`}>
        <Link href="/overview" className={styles.brand} aria-label="MyBISZMUN home">
          <Image src={unEmblem} alt="" width={34} height={30} className={styles.emblem} preload unoptimized />
          <span className={styles.wordmark}>
            <span className={styles.my}>My</span>
            BISZ<span className={styles.mun}>MUN</span>
          </span>
        </Link>
        <HeaderActions name={user ? user.name || user.email || "Participant" : undefined} email={user?.email} />
      </div>
    </header>
  );
}
