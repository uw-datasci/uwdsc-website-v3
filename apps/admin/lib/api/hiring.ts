/**
 * Hiring API Functions
 *
 * Client-side API calls for the hiring dashboard (president-only).
 */

import { createApiError } from "./error";
import type { ApplicationReviewStatus } from "@uwdsc/common/types";
import type { HiringApplicantsResponse } from "@/types/hiring";

export async function getHiringApplicants(): Promise<HiringApplicantsResponse> {
  const response = await fetch("/api/applications/hiring");
  const data = await response.json();
  if (!response.ok) throw createApiError(data, response.status);
  return data as HiringApplicantsResponse;
}

export async function updateSelectionStatus(
  selectionId: string,
  status: ApplicationReviewStatus,
  source?: "application" | "returning_exec"
): Promise<void> {
  const response = await fetch(`/api/applications/hiring/selections/${selectionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, source }),
  });
  if (!response.ok) {
    const data = await response.json();
    throw createApiError(data, response.status);
  }
}
