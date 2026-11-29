/**
 * Exec Team API Functions
 *
 * Client-side API calls for the president-only Exec Team page.
 */

import type { ExecAlum, ExecTeamChanges, ExecTeamRoster } from "@uwdsc/common/types";
import { createApiError } from "./error";
import { parseJsonResponse } from "./parse-response";

export async function getExecTeamRoster(): Promise<ExecTeamRoster> {
  const response = await fetch("/api/exec-team");
  const data = await parseJsonResponse<ExecTeamRoster>(response);
  if (!response.ok) throw createApiError(data, response.status);
  return data;
}

/** Assign positions and retire people in one save. All or nothing. */
export async function updateExecTeam(changes: ExecTeamChanges): Promise<void> {
  const response = await fetch("/api/exec-team", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!response.ok) {
    const data = await parseJsonResponse(response);
    throw createApiError(data, response.status);
  }
}

export async function getExecAlumni(search?: string): Promise<ExecAlum[]> {
  const params = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  const response = await fetch(`/api/exec-team/alumni${params}`);
  const data = await parseJsonResponse<{ alumni: ExecAlum[] }>(response);
  if (!response.ok) throw createApiError(data, response.status);
  return data.alumni;
}
