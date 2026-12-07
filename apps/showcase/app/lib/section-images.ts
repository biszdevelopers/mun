async function loadFirstAvailable(
  sources: string[],
): Promise<string | undefined> {
  for (const source of sources.filter((src) => src.trim())) {
    const image = new Image();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      image.src = source;
      await Promise.race([
        image.decode(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Image timed out")),
            6000,
          );
        }),
      ]);
      return source;
    } catch {
      image.src = "";
      // Try the next source after a network error, decode error, or timeout.
    } finally {
      clearTimeout(timeout);
    }
  }
}

const pending = new Map<string, Promise<Record<string, string | undefined>>>();

export function loadSectionImages(images: Record<string, string[]>) {
  // Share the selected sources between the loading screen and the collage.
  const key = JSON.stringify(images);
  const existing = pending.get(key);
  if (existing) return existing;
  const task = Promise.all(
    Object.entries(images).map(
      async ([name, sources]) =>
        [name, await loadFirstAvailable(sources)] as const,
    ),
  ).then((entries) => Object.fromEntries(entries))
    .catch((error) => { pending.delete(key); throw error; });
  pending.set(key, task);
  return task;
}
