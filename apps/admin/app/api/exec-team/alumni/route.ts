import { RaftResponse } from "@uw-datasci/raft";
import { execTeamService } from "@uwdsc/admin";
import { withPresAccess } from "@/guards/withPresAccess";

/**
 * GET /api/exec-team/alumni?search=
 * Former execs (`alum` role). President only.
 */
export const GET = withPresAccess(async (request) => {
  const search = new URL(request.url).searchParams.get("search") ?? undefined;
  return RaftResponse.ok({ alumni: await execTeamService.getAlumni(search) });
});
