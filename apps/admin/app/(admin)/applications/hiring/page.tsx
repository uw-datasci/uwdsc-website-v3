"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card } from "@uwdsc/ui";
import { toast } from "sonner";
import { ApplicationsError, ApplicationsLoading } from "@/components/applications";
import { ApplicantTable, HiringHeader } from "@/components/applications/hiring";
import { getHiringApplicants, updateSelectionStatus } from "@/lib/api";
import {
  buildHiringSubteamOptions,
  filterApplicantsBySubteam,
  HIRING_SUBTEAM_ALL,
} from "@/lib/utils/applications";
import type { ApplicationReviewStatus, HiringApplicant } from "@uwdsc/common/types";

export default function HiringPage() {
  const [applicants, setApplicants] = useState<HiringApplicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nameSearch, setNameSearch] = useState("");
  const [subteamFilter, setSubteamFilter] = useState(HIRING_SUBTEAM_ALL);
  const [updatingSelectionId, setUpdatingSelectionId] = useState<string | null>(null);

  const fetchApplicants = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getHiringApplicants();
      setApplicants(data.applicants);
    } catch (err) {
      console.error("Error fetching hiring applicants:", err);
      setError(err instanceof Error ? err.message : "Failed to load applicants");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApplicants();
  }, [fetchApplicants]);

  const subteamOptions = useMemo(() => buildHiringSubteamOptions(applicants), [applicants]);

  const applicantsMatchingName = useMemo(() => {
    const query = nameSearch.trim().toLowerCase();
    if (!query) return applicants;
    return applicants.filter((app) => app.full_name.toLowerCase().includes(query));
  }, [applicants, nameSearch]);

  const filteredApplicants = useMemo(
    () => filterApplicantsBySubteam(applicantsMatchingName, subteamFilter),
    [applicantsMatchingName, subteamFilter]
  );

  useEffect(() => {
    if (!subteamOptions.some((o) => o.value === subteamFilter)) {
      setSubteamFilter(HIRING_SUBTEAM_ALL);
    }
  }, [subteamOptions, subteamFilter]);

  const handleSelectionStatusChange = async (
    selectionId: string,
    nextStatus: ApplicationReviewStatus,
    source?: "application" | "returning_exec"
  ) => {
    setUpdatingSelectionId(selectionId);

    try {
      await updateSelectionStatus(selectionId, nextStatus, source);
      toast.success("Status updated");
      await fetchApplicants();
    } catch (err) {
      console.error("Error updating selection status:", err);
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setUpdatingSelectionId(null);
    }
  };

  if (loading) return <ApplicationsLoading />;
  if (error) return <ApplicationsError message={error} />;

  return (
    <div className="mt-8 flex h-[calc(100vh-130px)] flex-col">
      <HiringHeader
        applicantCount={filteredApplicants.length}
        nameSearch={nameSearch}
        onNameSearchChange={setNameSearch}
        subteamFilter={subteamFilter}
        onSubteamFilterChange={setSubteamFilter}
        subteamOptions={subteamOptions}
      />
      <Card className="flex-1 overflow-hidden p-0">
        <ApplicantTable
          applicants={filteredApplicants}
          updatingSelectionId={updatingSelectionId}
          onSelectionStatusChange={handleSelectionStatusChange}
        />
      </Card>
    </div>
  );
}
