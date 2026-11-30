// Keep the outgoing viewport on screen while React prepares the next route.
// A shadow root isolates its IDs, loading markers, and theme selectors from the
// incoming page. This is a visual snapshot; only the live route is accessible.
export function capturePageSnapshot() {
  const page = document.querySelector<HTMLElement>("[data-page-viewport]");
  if (!page) return () => {};

  const host = document.createElement("div");
  host.dataset.pageSnapshot = "true";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  Object.assign(host.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: `${document.documentElement.clientWidth}px`,
    height: "100dvh",
    zIndex: "2147483646",
    overflow: "hidden",
    isolation: "isolate",
    // Fixed descendants belong to the captured viewport, not the live page.
    transform: "translateZ(0)",
  });
  const shadow = host.attachShadow({ mode: "open" });
  const sheets: CSSStyleSheet[] = [];
  for (const source of document.styleSheets) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(Array.from(source.cssRules, (rule) => rule.cssText).join("\n"));
      sheets.push(sheet);
    } catch {
      // Cross-origin stylesheets cannot expose cssRules; keep their URL instead.
      if (source.ownerNode instanceof HTMLLinkElement) {
        shadow.append(source.ownerNode.cloneNode(true));
      }
    }
  }
  shadow.adoptedStyleSheets = sheets;

  const root = document.documentElement.cloneNode(false) as HTMLElement;
  root.removeAttribute("data-app-loading");
  const computed = getComputedStyle(document.documentElement);
  // :root rules do not match inside a shadow tree. Carry over their resolved
  // variables so the old light/dark appearance survives a change of layout.
  for (const property of computed) {
    if (property.startsWith("--")) root.style.setProperty(property, computed.getPropertyValue(property));
  }
  Object.assign(root.style, {
    display: "block",
    height: "100%",
    width: "100%",
    overflow: "auto",
    scrollbarWidth: "none",
    scrollBehavior: "auto",
    background: computed.backgroundColor,
    color: computed.color,
    colorScheme: computed.colorScheme,
  });
  const body = document.body.cloneNode(false) as HTMLElement;
  const copy = page.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("script").forEach((script) => script.remove());
  // cloneNode copies canvas dimensions but not the rendered pixels.
  const canvases = copy.querySelectorAll("canvas");
  page.querySelectorAll("canvas").forEach((canvas, index) => {
    if (canvas.width && canvas.height) {
      canvases[index]?.getContext("2d")?.drawImage(canvas, 0, 0);
    }
  });
  copy.querySelectorAll("video, audio").forEach((media) => {
    media.removeAttribute("autoplay");
  });
  body.append(copy);
  root.append(body);
  shadow.append(root);
  document.body.append(host);
  root.scrollTo({ left: window.scrollX, top: window.scrollY, behavior: "instant" });

  return () => host.remove();
}
