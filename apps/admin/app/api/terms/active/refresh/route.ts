import { RaftResponse } from "@uw-datasci/raft";
import { applicationService } from "@uwdsc/admin";
import { withPresAccess } from "@/guards/withPresAccess";

/**
 * POST /api/terms/active/refresh
 * Re-sync which term is active with today's date. `is_active` is only
 * recomputed when a term row is written, so it goes stale at rollover.
 * President only.
 */
export const POST = withPresAccess(async () => {
  const term = await applicationService.refreshActiveTerm();
  return RaftResponse.ok({ term });
});
