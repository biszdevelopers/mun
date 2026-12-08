import "server-only";

import { APIError } from "@basis/schema/api";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { readLimitedText } from "@biszmun/storage";
import { getSettings } from "../settings";
import type { PlatformSettings } from "../settings/schema";
import { FormCatalogCache } from "./cache";
import { assetUrlSchema, formCatalogSchema, type Application } from "./schema";

const FORM_FETCH_TIMEOUT_MS = 10_000;

const runtime = globalThis as typeof globalThis & {
  munFormCatalog?: { source: string; cache: FormCatalogCache };
};

function formCache() {
  const mode = z.enum(["local", "remote"]).parse(process.env.FORMS_SYNC || "local");
  const url = mode === "remote" ? assetUrlSchema.parse(process.env.JSON_SOURCE_FORMS) : undefined;
  const source = url || "local";
  const load = async () => {
    if (!url) return JSON.parse(await readFile(path.resolve(process.cwd(), "../../forms.snapshot.json"), "utf8"));
    try {
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(FORM_FETCH_TIMEOUT_MS), cache: "no-store" });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Application catalog request failed (HTTP ${response.status})`);
      }
      return JSON.parse(await readLimitedText(response, 10 * 1024 * 1024));
    } catch (error) {
      throw Object.assign(new APIError("forms_unavailable", "Applications are temporarily unavailable. Please try again later.", 503), {
        cause: new Error(`Application catalog request to ${url.split("?", 1)[0]} failed (timeout: ${FORM_FETCH_TIMEOUT_MS}ms).`, { cause: error }),
      });
    }
  };
  if (process.env.NODE_ENV === "development") {
    runtime.munFormCatalog?.cache.dispose();
    runtime.munFormCatalog = undefined;
    const list = async (): Promise<Application[]> => Object.entries(formCatalogSchema.parse(await load()))
      .map(([id, form]) => ({ ...form, id }));
    return { list, get: async (id: string) => (await list()).find(form => form.id === id) ?? null };
  }
  if (runtime.munFormCatalog?.source !== source) {
    runtime.munFormCatalog?.cache.dispose();
    const cache = new FormCatalogCache(load);
    runtime.munFormCatalog = { source, cache };
  }
  return runtime.munFormCatalog.cache;
}

export async function preloadApplications() {
  await formCache().list();
}

export async function getApplication(id: string) {
  return formCache().get(z.uuid().parse(id));
}

export function availableApplications(forms: Application[], settings: PlatformSettings, now = Date.now()) {
  const time = now / 1000;
  const open = forms.filter((form) => form.open <= time && time < form.close);
  for (const form of open) {
    if (!settings.application[String(form.category)]) throw new Error(`Unknown application category: ${form.category}`);
  }
  return open.sort((a, b) => a.close - b.close || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export async function listAvailableApplications() {
  const [forms, settings] = await Promise.all([formCache().list(), getSettings()]);
  return availableApplications(forms, settings).map((form) => ({ ...form, categoryInfo: settings.application[String(form.category)] }));
}
