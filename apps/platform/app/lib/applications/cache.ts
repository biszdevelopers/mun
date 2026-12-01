import "server-only";

import { logServerError } from "@biszmun/storage/logging";
import { formCatalogSchema, type Application, type FormDefinition } from "./schema";

export const FORM_TTL_MS = 10 * 60_000;
export const FORM_SWEEP_MS = 60_000;

export class FormCatalogCache {
  private forms = new Map<string, FormDefinition>();
  private loaded = false;
  private loadedUntil = 0;
  private pending?: Promise<void>;
  private timer: ReturnType<typeof setInterval>;

  constructor(private load: () => Promise<unknown>, private now = Date.now) {
    this.timer = setInterval(() => this.sweep(), FORM_SWEEP_MS);
    this.timer.unref();
  }

  sweep() {
    if (!this.loaded || this.pending || this.loadedUntil > this.now()) return;
    void this.refresh().catch(error => {
      logServerError(error, { app: "platform", status: 503, errorCode: "forms_refresh_failed" });
    });
  }

  private refresh() {
    this.pending ??= (async () => {
      const catalog = formCatalogSchema.parse(await this.load());
      this.forms = new Map(Object.entries(catalog));
      this.loaded = true;
      this.loadedUntil = this.now() + FORM_TTL_MS;
    })().catch(error => {
      this.loadedUntil = this.now() + FORM_SWEEP_MS;
      throw error;
    }).finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async ready() {
    if (!this.loaded) await this.refresh();
    else this.sweep();
  }

  async get(id: string): Promise<Application | null> {
    await this.ready();
    const entry = this.forms.get(id);
    return entry ? { ...entry, id } : null;
  }

  async list(): Promise<Application[]> {
    await this.ready();
    return Array.from(this.forms, ([id, entry]) => ({ ...entry, id }));
  }

  dispose() {
    clearInterval(this.timer);
    this.forms.clear();
    this.loadedUntil = 0;
    this.loaded = false;
  }
}
