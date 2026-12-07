"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { usePageLoading } from "./PageLoadingProvider";
import styles from "./NavigationLoadingBar.module.css";
import { capturePageSnapshot } from "../lib/page-snapshot";

const MINIMUM_DURATION = 750;
const FINISH_DURATION = 220;

function RouteCommit({ check }: { check: { current: () => void } }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => { check.current(); }, [check, pathname, searchParams]);
  return null;
}

export default function NavigationLoadingBar() {
  const element = useRef<HTMLDivElement>(null);
  const { isPageLoading } = usePageLoading();
  const pendingTasks = useRef(isPageLoading);
  pendingTasks.current = isPageLoading;
  const checkReadiness = useRef<() => void>(() => {});

  useEffect(() => {
    const bar = element.current!;
    let currentRoute = window.location.pathname + window.location.search;
    let destination = currentRoute;
    let active = true;
    let startedAt = performance.now();
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let finishing = false;
    let restoreFragment = true;
    let resetScrollToTop = false;
    let removeSnapshot: (() => void) | undefined;

    function cancelFinish() {
      clearTimeout(finishTimer);
      clearTimeout(revealTimer);
      cancelAnimationFrame(frame);
      finishing = false;
    }

    function start(nextRoute: string, scrollToFragment = true, preserveView = true) {
      if (!active && preserveView && !removeSnapshot) {
        removeSnapshot = capturePageSnapshot();
      }
      destination = nextRoute;
      // A cancelled, redirected or stalled navigation must not hide the page forever.
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        destination = window.location.pathname + window.location.search;
        check();
      }, 15_000);
      restoreFragment = scrollToFragment;
      resetScrollToTop = scrollToFragment && preserveView;
      const wasFinishing = finishing;
      cancelFinish();
      document.documentElement.dataset.appLoading = "true";
      if (active) {
        if (wasFinishing) {
          bar.style.removeProperty("transform");
          bar.dataset.state = "loading";
        }
        return;
      }
      active = true;
      startedAt = performance.now();
      bar.dataset.state = "loading";
      bar.style.removeProperty("transform");
      bar.setAttribute("aria-hidden", "false");
    }

    function reveal() {
      if (!finishing) return;
      finishing = false;
      active = false;
      bar.dataset.state = "idle";
      bar.setAttribute("aria-hidden", "true");
      delete document.documentElement.dataset.appLoading;
      // Next may retain the previous scroll position while the incoming route
      // is hidden. Reset ordinary navigation before removing the old view.
      // History traversal keeps the browser's restored position instead.
      if (resetScrollToTop) {
        window.scrollTo({ left: 0, top: 0, behavior: "instant" });
      }
      // Heading IDs are generated during hydration, after the browser/Next has
      // already tried to locate the hash. Retry against the complete layout,
      // in the same frame as reveal, so there is no visible jump or smooth pan.
      if (restoreFragment && window.location.hash) {
        let id = window.location.hash.slice(1);
        try { id = decodeURIComponent(id); } catch { /* Keep literal malformed hashes. */ }
        const target = document.getElementById(id) ?? document.getElementsByName(id)[0];
        target?.scrollIntoView({ behavior: "instant", block: "start" });
      }
      clearTimeout(watchdog);
      removeSnapshot?.();
      removeSnapshot = undefined;
    }

    function check() {
      currentRoute = window.location.pathname + window.location.search;
      const pending = document.querySelector('[data-page-loading="true"]');
      if ((pending || pendingTasks.current) && !active) start(currentRoute, true, false);
      if (!active) return;
      if (pending || pendingTasks.current || destination !== currentRoute || document.readyState === "loading") {
        // A streamed segment can arrive while the bar is completing.
        if (finishing) {
          cancelFinish();
          bar.style.removeProperty("transform");
          bar.dataset.state = "loading";
        }
        clearTimeout(finishTimer);
        return;
      }
      if (finishing) return;
      clearTimeout(finishTimer);
      finishTimer = setTimeout(() => {
        // Continue from the server-started animation, never from zero.
        const position = getComputedStyle(bar).transform;
        bar.style.transform = position;
        bar.dataset.state = "finishing";
        finishing = true;
        frame = requestAnimationFrame(() => {
          bar.style.transform = "scaleX(1)";
          // The transition event is the reveal boundary. The fallback covers
          // browsers that suppress animation events in a background tab.
          revealTimer = setTimeout(reveal, FINISH_DURATION + 100);
        });
      }, Math.max(0, MINIMUM_DURATION - (performance.now() - startedAt)));
    }

    checkReadiness.current = check;
    document.documentElement.dataset.appLoading = "true";
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-page-loading"],
    });

    function startNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      const route = url.pathname + url.search;
      if (url.origin !== window.location.origin || route === currentRoute) return;
      start(route);
    }

    function startHistoryNavigation() {
      const route = window.location.pathname + window.location.search;
      if (route === currentRoute) return;
      start(route, false);
      check();
    }

    // In browsers with the Navigation API, restored React content can commit
    // before popstate. Capture the old viewport at the earlier traverse event.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    function prepareHistoryNavigation(event: Event) {
      const traversal = event as Event & { navigationType: string; destination: { url: string } };
      if (traversal.navigationType !== "traverse") return;
      const url = new URL(traversal.destination.url);
      const route = url.pathname + url.search;
      if (url.origin === window.location.origin && route !== currentRoute) start(route, false);
    }

    function finishTransition(event: TransitionEvent) {
      if (event.propertyName === "transform") reveal();
    }

    // Capture runs before Next's handler commits even a prefetched route.
    document.addEventListener("click", startNavigation, true);
    window.addEventListener("popstate", startHistoryNavigation, true);
    navigation?.addEventListener("navigate", prepareHistoryNavigation);
    document.addEventListener("DOMContentLoaded", check);
    bar.addEventListener("transitionend", finishTransition);
    check();
    return () => {
      observer.disconnect();
      cancelFinish();
      clearTimeout(watchdog);
      removeSnapshot?.();
      checkReadiness.current = () => {};
      document.removeEventListener("click", startNavigation, true);
      window.removeEventListener("popstate", startHistoryNavigation, true);
      navigation?.removeEventListener("navigate", prepareHistoryNavigation);
      document.removeEventListener("DOMContentLoaded", check);
      bar.removeEventListener("transitionend", finishTransition);
    };
  }, []);

  useEffect(() => {
    checkReadiness.current();
  }, [isPageLoading]);

  return (
    <>
      <div
        ref={element}
        className={styles.bar}
        data-navigation-progress
        data-state="loading"
        role="progressbar"
        aria-label="Loading page"
        aria-valuemin={0}
        aria-valuemax={100}
      />
      <Suspense fallback={null}>
        <RouteCommit check={checkReadiness} />
      </Suspense>
    </>
  );
}
