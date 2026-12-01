"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Bell, LogIn, LogOut, UserRound } from "lucide-react";
import styles from "./HeaderActions.module.css";
import MutationForm from "./MutationForm";
import { AsyncButton } from "./ui/AsyncButton";

export default function HeaderActions({ name, email, picture }: { name?: string; email?: string; picture?: string }) {
  const signedIn = Boolean(name);
  const [open, setOpen] = useState<"notifications" | "account" | null>(null);
  const [photoSource, setPhotoSource] = useState(picture || "/api/auth/picture");
  const [photoFailed, setPhotoFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const notificationsButton = useRef<HTMLButtonElement>(null);
  const authActionButton = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !open) return;
      (open === "account" ? accountButton : notificationsButton).current?.focus();
      setOpen(null);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useEffect(() => {
    if (open === "account") authActionButton.current?.focus();
  }, [open]);

  return (
    <div ref={root} className={styles.actions} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
    }}>
      <button
        ref={notificationsButton}
        type="button"
        className={`${styles.iconButton} ${!signedIn ? styles.guest : ""}`}
        aria-label="Notifications"
        aria-expanded={open === "notifications"}
        aria-controls={`${id}-notifications`}
        onClick={() => setOpen(open === "notifications" ? null : "notifications")}
      >
        <Bell size={19} aria-hidden="true" />
      </button>
      <button
        ref={accountButton}
        type="button"
        className={`${styles.iconButton} ${styles.accountButton} ${!signedIn ? styles.guest : ""}`}
        aria-label={signedIn ? `Account menu for ${name}` : "Guest account menu"}
        aria-expanded={open === "account"}
        aria-controls={`${id}-account`}
        onClick={() => setOpen(open === "account" ? null : "account")}
      >
        {!signedIn || photoFailed ? <UserRound size={20} aria-hidden="true" /> : (
          // A same-origin endpoint serves the authenticated user's Basis photo.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoSource} width={30} height={30} alt="" className={styles.photo} onError={() => {
            if (photoSource !== "/api/auth/picture") setPhotoSource("/api/auth/picture");
            else setPhotoFailed(true);
          }} />
        )}
      </button>
      {(
        <div id={`${id}-notifications`} className={styles.dropdown} data-open={open === "notifications"} inert={open !== "notifications"} aria-hidden={open !== "notifications"} role="region" aria-label="Notifications">
          <h2 className={styles.heading}>Notifications</h2>
          <p className={styles.empty}>{signedIn ? "No notifications yet." : "Sign in to view notifications"}</p>
        </div>
      )}
      {(
        <div id={`${id}-account`} className={styles.dropdown} data-open={open === "account"} inert={open !== "account"} aria-hidden={open !== "account"}>
          <div className={styles.identity}>
            <strong>{signedIn ? name : "Not logged in"}</strong>
            {email && <span>{email}</span>}
          </div>
          {signedIn ? (
            <MutationForm action="/api/auth/logout">
              {pending => <AsyncButton ref={authActionButton} className={styles.signOut} type="submit" pending={pending}>
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </AsyncButton>}
            </MutationForm>
          ) : (
            <form action="/api/auth/login" method="get">
              <AsyncButton ref={authActionButton} className={styles.signOut} type="submit">
                <LogIn size={16} aria-hidden="true" />
                Sign in
              </AsyncButton>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
