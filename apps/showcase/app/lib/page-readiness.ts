// Prepare the actual rendered elements, including media below the fold. Waiting
// on load alone is insufficient: the browser still needs to decode image pixels.
export function observePageReadiness(root: HTMLElement, onReady: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const tracked = new Map<Element, { source: string; ready: Promise<unknown> }>();
  const backgrounds = new Map<string, Promise<unknown>>();
  let revision = 0;

  function waitForEvent(target: EventTarget, success: string) {
    return new Promise<void>((resolve) => {
      function finish() {
        target.removeEventListener(success, finish);
        target.removeEventListener("error", finish);
        signal.removeEventListener("abort", finish);
        resolve();
      }
      target.addEventListener(success, finish, { once: true });
      target.addEventListener("error", finish, { once: true });
      signal.addEventListener("abort", finish, { once: true });
    });
  }

  async function imageReady(image: HTMLImageElement) {
    image.loading = "eager";
    if (!image.complete) await waitForEvent(image, "load");
    if (signal.aborted) return;
    // A failed asset settles too, so an unavailable remote file cannot deadlock.
    await image.decode().catch(() => {});
  }

  function preloadImage(url: string) {
    if (!backgrounds.has(url)) {
      const image = new Image();
      image.src = url;
      backgrounds.set(url, imageReady(image));
    }
    return backgrounds.get(url)!;
  }

  async function prepare() {
    const version = ++revision;
    const pending: Promise<unknown>[] = [];
    for (const media of root.querySelectorAll<HTMLImageElement | HTMLMediaElement>("img, video, audio")) {
      const mediaSources = [media.getAttribute("src") ?? "", ...Array.from(media.querySelectorAll("source"), (item) => item.src)];
      const source = media instanceof HTMLImageElement
        ? `${media.currentSrc}|${media.src}|${media.srcset}`
        : `${media.currentSrc}|${mediaSources.join("|")}`;
      if (tracked.get(media)?.source !== source) {
        let ready: Promise<unknown>;
        if (media instanceof HTMLImageElement) {
          ready = imageReady(media);
        } else {
          media.preload = "auto";
          ready = media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA || media.error || !mediaSources.some(Boolean)
            ? Promise.resolve()
            : waitForEvent(media, "loadeddata");
        }
        tracked.set(media, { source, ready });
      }
      pending.push(tracked.get(media)!.ready);
      if (media instanceof HTMLVideoElement && media.poster) {
        pending.push(preloadImage(media.poster));
      }
    }
    for (const element of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
      const style = getComputedStyle(element);
      const images = `${style.backgroundImage}, ${style.maskImage}`;
      for (const match of images.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
        pending.push(preloadImage(match[1]));
      }
    }
    if (document.readyState === "loading") {
      pending.push(waitForEvent(document, "DOMContentLoaded"));
    }
    pending.push(document.fonts.ready);
    await Promise.all(pending);
    // Let hydration effects, the TOC state update, and final layout commit while
    // the page is still hidden. The bar's final transition reveals this DOM.
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    if (signal.aborted || version !== revision || root.querySelector('[data-page-loading="true"]')) return;
    observer.disconnect();
    onReady();
  }

  const observer = new MutationObserver(() => { void prepare(); });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", "srcset", "sizes", "poster", "style", "class", "data-page-loading"],
  });
  void prepare();
  return () => {
    observer.disconnect();
    controller.abort();
  };
}
