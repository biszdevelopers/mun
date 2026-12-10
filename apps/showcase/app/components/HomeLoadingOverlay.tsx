import styles from "../page.module.css";
import LoadingOverlay from "./LoadingOverlay";

export default function HomeLoadingOverlay() {
  return <LoadingOverlay className={styles.loading} />;
}
