import { z } from "zod";

import { requireApiViewer } from "@/lib/server/auth";
import { issueCounselTicket } from "@/lib/server/counsellor";
import { env } from "@/lib/server/env";
import { assertUuid, handleRouteError, HttpError } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getGradedScreening } from "@/lib/server/screenings";

/**
 * POST /api/screenings/[id]/counsel  body: { language: "en" | "ur" }
 * A short-lived, single-use ticket for the voice counsellor relay (Gemini Live on Vertex AI).
 * Issued only to users who may read this screening (RLS); the ticket carries the grounded instruction.
 */
const Body = z.object({ language: z.enum(["en", "ur"]) });

export async function POST(req: Request, ctx: RouteContext<"/api/screenings/[id]/counsel">) {
  const limited = rateLimit(req, "counsel", 6, 60_000);
  if (limited) return limited;
  try {
    if (!env.liveConfigured()) throw new HttpError(503, "The voice counsellor is not available.", "live_not_configured");
    const { db } = await requireApiViewer();
    const id = assertUuid((await ctx.params).id);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "language must be 'en' or 'ur'.", "invalid_request");
    const screening = await getGradedScreening(db, id);
    return Response.json(issueCounselTicket(screening, parsed.data.language), { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return handleRouteError(err, "screenings/[id]/counsel");
  }
}
