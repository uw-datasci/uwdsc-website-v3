import { RaftResponse } from "@uw-datasci/raft";
import { execTeamService } from "@uwdsc/admin";
import { withPresAccess } from "@/guards/withPresAccess";
import { execTeamChangesSchema } from "@/lib/schemas/execTeam";

/**
 * GET /api/exec-team
 * The current exec team plus the positions and subteams used to edit it. President only.
 */
export const GET = withPresAccess(async () => {
  return RaftResponse.ok(await execTeamService.getRoster());
});

/**
 * PATCH /api/exec-team
 * Assign people to positions and retire people, in one transaction. Access levels follow
 * from positions; the public team page follows too. President only, and never for the
 * caller's own row (403).
 */
export const PATCH = withPresAccess(async (request, _context, user) => {
  const parsed = execTeamChangesSchema.safeParse(await request.json());
  if (!parsed.success) {
    return RaftResponse.badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
  }

  await execTeamService.applyChanges(parsed.data, user.id);
  return RaftResponse.ok({ success: true });
});
