import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Markdown from "react-markdown";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";
import { APIError } from "@basis/schema/api";
import { requireApplication, findDraft } from "@/app/lib/drafts/store";
import { guestCookie } from "@/app/lib/drafts/guest";
import { cookieSettings } from "@/app/lib/auth/config";
import { getSession } from "@/app/lib/auth/session";
import DraftForm from "@/app/components/DraftForm";
import { Alert, AlertDescription } from "@/app/components/ui/alert";
import styles from "../../../dashboard.module.css";
import formStyles from "../form.module.css";

export default async function FillApplication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await requireApplication(id).catch((error) => {
    if (error instanceof APIError && error.status === 404) notFound();
    throw error;
  });
  const cookieStore = await cookies();
  const session = await getSession(cookieStore.get(cookieSettings().session)?.value);
  if (form.eligibility === "member" && !session) redirect(`/applications/${id}`);
  if (!await findDraft(id, cookieStore.get(guestCookie().name)?.value, cookieStore.get(cookieSettings().session)?.value)) redirect(`/applications/${id}`);
  return (
    <>
      <Link href={`/applications/${id}`} className={formStyles.back}><ArrowLeft size={16} aria-hidden="true" />Back to application</Link>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{form.title}</h1>
      </header>
      <div className={formStyles.markdown}><Markdown skipHtml components={{ img: ({ src, alt }) => typeof src === "string" && src.startsWith("https://assets.bisz.dev/") ? <img src={src} alt={alt ?? ""} /> : null }}>{form.description}</Markdown></div>
      <Alert className={formStyles.autosaveNotice}>
        <Info aria-hidden="true" />
        <AlertDescription>
          Work is saved automatically.
          {!session && " As a guest, clearing your browser session or storage may cause you to lose access to your draft."}
        </AlertDescription>
      </Alert>
      <DraftForm key={id} application={form} />
    </>
  );
}
