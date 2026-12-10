"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ClipboardList, ClipboardCheck, Star } from "lucide-react";
import styles from "./DashboardNavigation.module.css";

const sections = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/forms/registration", label: "Registration", icon: ClipboardList },
  { href: "/forms/application", label: "Application", icon: Star },
  { href: "/status", label: "Status", icon: ClipboardCheck },
];

export default function DashboardNavigation() {
  const pathname = usePathname();
  return (
    <nav className={styles.navigation} aria-label="Dashboard">
      {sections.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={styles.link} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
