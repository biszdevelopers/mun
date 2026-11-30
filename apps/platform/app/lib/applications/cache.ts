import "server-only";

import { formCatalogSchema, type Application, type FormDefinition } from "./schema";

export const FORM_TTL_MS = 10 * 60_000;
export const FORM_SWEEP_MS = 60_000;

export class FormCatalogCache {
  private forms = new Map<string, { value: FormDefinition; expiresAt: number }>();
  private loadedUntil = 0;
  private pending?: Promise<void>;
  private timer: ReturnType<typeof setInterval>;

  constructor(private load: () => Promise<unknown>, private now = Date.now) {
    this.timer = setInterval(() => this.sweep(), FORM_SWEEP_MS);
    this.timer.unref();
  }

  sweep() {
    for (const [id, entry] of this.forms) {
      if (entry.expiresAt <= this.now()) this.forms.delete(id);
    }
  }

  private async ready() {
    this.sweep();
    if (this.loadedUntil > this.now()) return;
    this.pending ??= (async () => {
      const catalog = formCatalogSchema.parse(await this.load());
      const expiresAt = this.now() + FORM_TTL_MS;
      this.forms = new Map(Object.entries(catalog).map(([id, value]) => [id, { value, expiresAt }]));
      this.loadedUntil = expiresAt;
    })().finally(() => { this.pending = undefined; });
    await this.pending;
  }

  async get(id: string): Promise<Application | null> {
    await this.ready();
    const entry = this.forms.get(id);
    return entry ? { ...entry.value, id } : null;
  }

  async list(): Promise<Application[]> {
    await this.ready();
    return Array.from(this.forms, ([id, entry]) => ({ ...entry.value, id }));
  }

  dispose() {
    clearInterval(this.timer);
    this.forms.clear();
    this.loadedUntil = 0;
  }
}
