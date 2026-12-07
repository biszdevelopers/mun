"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePageLoading } from "../components/PageLoadingProvider";
import { observePageReadiness } from "../lib/page-readiness";
import styles from "./article.module.css";
import WikiTopbar from "./WikiTopbar";

type Heading = { id: string; title: string; level: number };
type Outline = { pathname: string; headings: Heading[] };

export default function WikiShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const contentRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("Wiki");
  const [outline, setOutline] = useState<Outline | null>(null);
  const [readyPathname, setReadyPathname] = useState<string | null>(null);
  const { beginLoading } = usePageLoading();

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    function updateOutline() {
      if (!content) return;
      setTitle(
        (
          content.querySelector("[data-article-title]") ??
          content.querySelector("h1")
        )?.textContent ?? "Wiki",
      );
      const used = new Set<string>();
      // Seed with existing element ids so generated heading anchors never duplicate them.
      for (const element of content.querySelectorAll("[id]")) {
        if (!/^H[1-6]$/.test(element.tagName)) used.add(element.id);
      }
      const outline = Array.from(content.querySelectorAll("h2, h3")).map(
        (heading) => {
          const title = heading.textContent ?? "";
          const base =
            heading.id ||
            title
              .toLowerCase()
              .replace(/[^\p{L}\p{N}]+/gu, "-")
              .replace(/^-|-$/g, "") ||
            "section";
          let id = base;
          let suffix = 2;
          while (used.has(id)) id = `${base}-${suffix++}`;
          used.add(id);
          heading.id = id;
          return { id, title, level: Number(heading.tagName.slice(1)) };
        },
      );
      setOutline({ pathname, headings: outline });
    }
    updateOutline();
    const observer = new MutationObserver(updateOutline);
    observer.observe(content, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [pathname]);

  useEffect(() => {
    const finish = beginLoading();
    const stop = observePageReadiness(shellRef.current!, () => {
      setReadyPathname(pathname);
      finish();
    });
    return () => {
      stop();
      finish();
    };
  }, [beginLoading, pathname]);

  const isPageLoading =
    readyPathname !== pathname || outline?.pathname !== pathname;

  return (
    <div
      ref={shellRef}
      className={styles.wiki}
      data-page-layout="wiki"
      data-page-loading={isPageLoading ? "true" : undefined}
      aria-busy={isPageLoading}
    >
      <a className={styles.skip} href="#article-content">
        Skip to content
      </a>
      <WikiTopbar />
      <div className={styles.grid} data-page-reveal>
        <aside className={styles.outline}>
          <div className={styles.sectionLabel}>Contents</div>
          <nav aria-label="Table of contents">
            {outline?.headings.map((heading) => (
              <a
                key={heading.id}
                href={`#${heading.id}`}
                className={heading.level === 3 ? styles.subheading : undefined}
              >
                {heading.title}
              </a>
            ))}
          </nav>
        </aside>
        <main id="article-content" className={styles.main} data-page-content>
          <div ref={contentRef}>{children}</div>
        </main>
      </div>
    </div>
  );
}
