import "server-only";

import { APIError } from "@basis/schema/api";
import { z } from "zod";

const text = z.object({ text: z.string() });
const responseSchema = z.object({
  suggestions: z.array(z.object({ placePrediction: z.object({
    placeId: z.string(), text,
    structuredFormat: z.object({ mainText: text, secondaryText: text.optional() }).optional(),
  }).optional() })).default([]),
});

export async function searchPlaces(query: string, placeTypes?: string[]) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new APIError("places_not_configured", "Location search is unavailable. You can enter the location manually.", 503);
  try {
    const response = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat" },
      body: JSON.stringify({ input: query, ...(placeTypes ? { includedPrimaryTypes: placeTypes } : {}) }),
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error(`Places request failed (HTTP ${response.status})`); }
    return responseSchema.parse(await response.json()).suggestions.flatMap(({ placePrediction: place }) => place ? [{
      id: place.placeId, label: place.text.text,
      name: place.structuredFormat?.mainText.text ?? place.text.text,
      address: place.structuredFormat?.secondaryText?.text ?? "",
    }] : []);
  } catch (error) {
    throw Object.assign(new APIError("places_unavailable", "Location search is temporarily unavailable. You can enter the location manually.", 503), { cause: error });
  }
}
