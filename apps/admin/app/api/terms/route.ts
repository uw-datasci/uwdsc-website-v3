import { RaftResponse } from "@uw-datasci/raft";
import { applicationService as adminApplicationService } from "@uwdsc/admin";
import { applicationService } from "@uwdsc/core";
import { withAuth } from "@/guards/withAuth";
import { withPresAccess } from "@/guards/withPresAccess";
import { createTermSchema } from "@/lib/schemas/term";

/**
 * GET /api/terms
 * Get all retained terms (ordered newest first).
 * Admin/exec only.
 */
export const GET = withAuth(async () => {
  const terms = await applicationService.getAllTerms();
  return RaftResponse.ok(terms);
});

/**
 * POST /api/terms
 * Create a term (code, start date, end date). President only.
 */
export const POST = withPresAccess(async (request) => {
  const body = await request.json();
  const parsed = createTermSchema.safeParse(body);
  if (!parsed.success) {
    return RaftResponse.badRequest(parsed.error.issues[0]?.message ?? "Invalid term payload");
  }

  const term = await adminApplicationService.createTerm(parsed.data);
  return RaftResponse.ok({ success: true, term });
});
