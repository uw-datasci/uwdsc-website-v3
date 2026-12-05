import { RaftResponse } from "@uw-datasci/raft";
import { z } from "zod";
import { isAdmin, readRoleClaims } from "@uwdsc/common/constants";
import { applicationService } from "@uwdsc/admin";
import { withAuth } from "@/guards/withAuth";
import { createAuthService, createResumeService } from "@/lib/services";

/**
 * GET /api/applications?termId=<uuid>
 * Applications (draft and submitted) for one term with full details, plus draft/submitted counts.
 * Defaults to the active term when termId is omitted.
 * Admin/exec only
 */
export const GET = withAuth(async (request, _context, user) => {
  const termId = new URL(request.url).searchParams.get("termId") ?? undefined;
  if (termId !== undefined && !z.uuid().safeParse(termId).success) {
    return RaftResponse.badRequest("termId must be a valid term ID");
  }

  const [applications, statusCounts, resumeService, authService] = await Promise.all([
    applicationService.getAllApplications(termId),
    applicationService.getApplicationCounts(termId),
    createResumeService(),
    createAuthService(),
  ]);

  const claims = readRoleClaims(user.app_metadata);
  const scope = await authService.getScopeForUser(claims);
  const canUsePositionReview = isAdmin(claims.role);

  // Hydrate resume_url with signed URLs from private storage bucket
  const applicationsWithResumes = await Promise.all(
    applications.map(async (app) => ({
      ...app,
      resume_url: await resumeService.getResumeUrl(app.profile_id),
    }))
  );

  return RaftResponse.ok({
    applications: applicationsWithResumes,
    statusCounts,
    positionReview: {
      canUse: canUsePositionReview,
      isPresident: scope.isPresident,
      vpPositionIds: scope.vpPositionIds,
      vpExecPositionIds: scope.vpExecPositionIds,
    },
  });
});
