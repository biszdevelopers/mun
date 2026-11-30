import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { APIError } from "@basis/schema/api";
import { requireApplication, findDraft, isOpen } from "@/app/lib/drafts/store";
import { guestCookie } from "@/app/lib/drafts/guest";
import { formatDeadline } from "@/app/lib/applications/dates";
import styles from "../../dashboard.module.css";
import formStyles from "./form.module.css";

export default async function ApplicationDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await requireApplication(id).catch((error) => {
    if (error instanceof APIError && error.status === 404) notFound();
    throw error;
  });
  const cookieStore = await cookies();
  const draft = await findDraft(id, cookieStore.get(guestCookie().name)?.value);
  const open = isOpen(form);
  return (
    <>
      <Link href="/applications" className={formStyles.back}><ArrowLeft size={16} aria-hidden="true" />Back to applications</Link>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{form.title}</h1>
        <p className={styles.description}>{form.brief}</p>
      </header>
      <div className={formStyles.metadata}>
        <span>{draft ? "In progress" : "Not started"}</span>
        <span>Complete by <time dateTime={new Date(form.close * 1000).toISOString()}>{formatDeadline(form.close)}</time></span>
      </div>
      <div className={formStyles.markdown}><Markdown skipHtml>{form.description}</Markdown></div>
      {!open && <p className={formStyles.notice}>This application is not open for editing.{draft && " Your saved draft is available to view."}</p>}
      {open ? (
        <form action={`/applications/${id}/start`} method="post">
          <button type="submit" className={formStyles.button}>{draft ? "Resume" : "Start"}<ArrowRight size={16} aria-hidden="true" /></button>
        </form>
      ) : draft ? <Link className={formStyles.button} href={`/applications/${id}/fill`}>View draft</Link> : null}
    </>
  );
}
