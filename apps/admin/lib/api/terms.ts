/**
 * Terms API Functions
 *
 * This file contains all term-related API calls.
 * Components should use these functions instead of making direct fetch calls.
 */

import type { Term } from "@uwdsc/common/types";
import type { CreateTermFormValues } from "@/lib/schemas/term";
import { createApiError } from "./error";

/**
 * Get all retained terms (newest first).
 *
 * @returns Promise with array of terms
 * @throws Error if request fails or unauthorized
 */
export async function getAllTerms(): Promise<Term[]> {
  const response = await fetch("/api/terms");

  const data = await response.json();

  if (!response.ok) throw createApiError(data, response.status);

  return data;
}

/**
 * Create a term. President only. Once it exists, a hiring cycle can target it.
 *
 * @throws Error if request fails, unauthorized, or the code/dates conflict (409)
 */
export async function createTerm(values: CreateTermFormValues): Promise<Term> {
  const response = await fetch("/api/terms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const data = await response.json();
  if (!response.ok) throw createApiError(data, response.status);
  return (data as { term: Term }).term;
}
