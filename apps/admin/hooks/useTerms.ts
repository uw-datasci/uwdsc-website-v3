"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { Term } from "@uwdsc/common/types";
import { createTerm, getAllTerms, refreshActiveTerm } from "@/lib/api/terms";
import type { CreateTermFormValues } from "@/lib/schemas/term";

export type TermsLoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; terms: Term[] };

/**
 * Loads every term for the settings page and exposes create/refresh.
 * `onTermsChanged` runs after either write so dependents (the schedule card,
 * which reads the active term) can reload.
 */
export function useTerms(onTermsChanged?: () => void) {
  const [loadState, setLoadState] = useState<TermsLoadState>({ status: "loading" });
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoadState({ status: "loading" });
    try {
      const terms = await getAllTerms();
      setLoadState({ status: "ready", terms });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load terms";
      setLoadState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Rethrows on failure so the form can stay dirty. */
  const create = useCallback(
    async (values: CreateTermFormValues) => {
      setCreating(true);
      try {
        const term = await createTerm(values);
        toast.success(`Created term ${term.code}`);
        await load();
        onTermsChanged?.();
        return term;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Something went wrong";
        toast.error(message);
        throw err;
      } finally {
        setCreating(false);
      }
    },
    [load, onTermsChanged]
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const active = await refreshActiveTerm();
      toast.success(active ? `Active term is now ${active.code}` : "No term covers today");
      await load();
      onTermsChanged?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setRefreshing(false);
    }
  }, [load, onTermsChanged]);

  return { loadState, load, create, creating, refresh, refreshing };
}
