import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { APIError } from "@basis/schema/api";
import { requireApplication, findDraft, isOpen } from "@/app/lib/drafts/store";
import { guestCookie } from "@/app/lib/drafts/guest";
import { cookieSettings } from "@/app/lib/auth/config";
import { canFillApplication } from "@/app/lib/applications/eligibility";
import TimeDescription from "@/app/components/TimeDescription";
import SubmitApplication from "@/app/components/SubmitApplication";
import { AsyncButton } from "@/app/components/ui/AsyncButton";
import { Alert, AlertDescription } from "@/app/components/ui/alert";
import styles from "../../dashboard.module.css";
import formStyles from "./form.module.css";

export default async function ApplicationDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await requireApplication(id).catch((error) => {
    if (error instanceof APIError && error.status === 404) notFound();
    throw error;
  });
  const cookieStore = await cookies();
  const allowed = await canFillApplication(form, cookieStore.get(cookieSettings().session)?.value);
  const draft = await findDraft(id, cookieStore.get(guestCookie().name)?.value, cookieStore.get(cookieSettings().session)?.value);
  const open = isOpen(form);
  const blockedReason = !allowed ? "Sign in with Basis to fill in this application."
    : !open ? (Date.now() / 1000 < form.open ? "This application is not open yet." : "The application deadline has passed.") : null;
  return (
    <>
      <Link href="/applications" className={formStyles.back}><ArrowLeft size={16} aria-hidden="true" />Back to applications</Link>
      <section className={formStyles.preview} aria-labelledby="form-title">
        <h1 id="form-title" className={styles.title}>{form.title}</h1>
        <div className={formStyles.metadata}>
          <div className={formStyles.deadline}><span>Complete by</span><TimeDescription seconds={form.close} /></div>
        </div>
        {form.alert && <Alert className={formStyles.reviewNotice}>
          <Info aria-hidden="true" />
          <AlertDescription>{form.alert}</AlertDescription>
        </Alert>}
        {form.review === "rolling" && <Alert className={formStyles.reviewNotice}>
          <Info aria-hidden="true" />
          <AlertDescription>
            This application is reviewed on a rolling basis. 
            You can check the status of your application in the <a href="/status">status</a> section once it has been reviewed.
            </AlertDescription>
        </Alert>}
        <div className={formStyles.markdown}><Markdown skipHtml components={{ img: ({ src, alt }) => typeof src === "string" && src.startsWith("https://assets.bisz.dev/") ? <img src={src} alt={alt ?? ""} /> : null }}>{form.description}</Markdown></div>
        {allowed && draft?.status === "submitted" ? (
          <div className={formStyles.submission}>
            <p className={formStyles.notice}>Your application has been submitted.{!form.resubmit && " Submission cannot be undone for this application."}</p>
            <Link className={formStyles.button} href={`/applications/${id}/fill`}>View application</Link>
            {open && form.resubmit && <form action={`/applications/${id}/undo`} method="post">
              <AsyncButton type="submit" className={`${formStyles.button} ${formStyles.secondary}`}>Undo submission and edit</AsyncButton>
            </form>}
          </div>
        ) : (
          <div>
            <div className={formStyles.applicationActions}>
              <form action={`/applications/${id}/start`} method="post">
                <AsyncButton type="submit" className={formStyles.button} disabled={Boolean(blockedReason)} aria-describedby={blockedReason ? "application-blocked-reason" : undefined}>{draft ? "Resume" : "Start"}<ArrowRight size={16} aria-hidden="true" /></AsyncButton>
              </form>
              {draft && !blockedReason && <SubmitApplication id={id} resubmit={form.resubmit} />}
              {draft && allowed && !open && <Link className={`${formStyles.button} ${formStyles.secondary}`} href={`/applications/${id}/fill`}>View draft</Link>}
            </div>
            {blockedReason && <p id="application-blocked-reason" className={formStyles.blockedReason}>{blockedReason}</p>}
          </div>
        )}
      </section>
    </>
  );
}
