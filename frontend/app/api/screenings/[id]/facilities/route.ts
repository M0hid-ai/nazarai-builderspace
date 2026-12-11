import { z } from "zod";

import { requireApiViewer } from "@/lib/server/auth";
import { assertUuid, handleRouteError, HttpError } from "@/lib/server/http";
import { defaultOrigin, nearestEyeCare, type FacilitiesResult } from "@/lib/server/maps";
import { rateLimit } from "@/lib/server/rate-limit";
import { getGradedScreening } from "@/lib/server/screenings";

/**
 * POST /api/screenings/[id]/facilities  body: { lat?, lng? }
 * Nearest eye-care facilities and drive times (Google Places + Routes) for a REFERRED screening.
 * The origin is the clinic device's location when shared, else REFERRAL_DEFAULT_ORIGIN.
 */
export const maxDuration = 30;

const Body = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export async function POST(req: Request, ctx: RouteContext<"/api/screenings/[id]/facilities">) {
  const limited = rateLimit(req, "facilities", 10, 60_000);
  if (limited) return limited;
  try {
    const { db } = await requireApiViewer();
    const id = assertUuid((await ctx.params).id);
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, "Invalid location.", "invalid_request");

    const s = await getGradedScreening(db, id); // RLS: only people who may read this screening
    if (!s.referable) throw new HttpError(409, "This result does not need a referral.", "not_referable");

    const { lat, lng } = parsed.data;
    const device = lat != null && lng != null ? { lat, lng } : null;
    const fallback = defaultOrigin();
    const origin = device ?? fallback;
    if (!origin) throw new HttpError(400, "Share the clinic's location to find nearby eye care.", "no_origin");

    const result: FacilitiesResult = {
      origin: { ...origin, source: device ? "device" : "default" },
      facilities: await nearestEyeCare(origin),
    };
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return handleRouteError(err, "screenings/[id]/facilities");
  }
}
