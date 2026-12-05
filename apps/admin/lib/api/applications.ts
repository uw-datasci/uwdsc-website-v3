/**
 * Applications API Functions
 *
 * Client-side API calls for the applications admin portal.
 */

import type { ApplicationReviewStatus } from "@uwdsc/common/types";
import type { ApplicationsListResponse } from "@/types/applications";
import { createApiError } from "./error";

/**
 * Get applications (draft and submitted) for one term with full details plus draft/submitted
 * counts. The server defaults to the active term when termId is omitted.
 *
 * @throws Error if request fails or unauthorized
 */
export async function getAllApplications(termId?: string): Promise<ApplicationsListResponse> {
  const params = new URLSearchParams();
  if (termId) params.append("termId", termId);
  const queryString = params.toString();

  const response = await fetch(
    queryString ? `/api/applications?${queryString}` : "/api/applications"
  );

  const data = await response.json();

  if (!response.ok) throw createApiError(data, response.status);

  return data as ApplicationsListResponse;
}

export async function updatePositionSelectionReviewStatus(
  selectionId: string,
  status: ApplicationReviewStatus
): Promise<void> {
  const response = await fetch(`/api/applications/review/${selectionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const data = await response.json();
    throw createApiError(data, response.status);
  }
}
