import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { APIError } from "@basis/schema/api";
import { requireApplication, findDraft } from "@/app/lib/drafts/store";
import { guestCookie } from "@/app/lib/drafts/guest";
import DraftForm from "@/app/components/DraftForm";
import styles from "../../../dashboard.module.css";

export default async function FillApplication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await requireApplication(id).catch((error) => {
    if (error instanceof APIError && error.status === 404) notFound();
    throw error;
  });
  const cookieStore = await cookies();
  if (!await findDraft(id, cookieStore.get(guestCookie().name)?.value)) redirect(`/applications/${id}`);
  return (
    <>
      <header className={styles.pageHeader}>
        <h1 className={styles.title}>{form.title}</h1>
        <p className={styles.description}>{form.brief}</p>
      </header>
      <DraftForm key={id} application={form} />
    </>
  );
}
