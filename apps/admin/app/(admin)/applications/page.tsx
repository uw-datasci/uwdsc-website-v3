"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { Card, Sheet, SheetContent, SheetTitle, cn, useIsMobile } from "@uwdsc/ui";
import { toast } from "sonner";

import {
  ApplicationList,
  ApplicationDetail,
  ApplicationsLoading,
  ApplicationsError,
  ApplicationsHeader,
} from "@/components/applications";
import {
  getAllApplications,
  getAllTerms,
  updatePositionSelectionReviewStatus,
} from "@/lib/api";
import type { PositionReviewScopeDto } from "@/types/applications";
import type { ApplicationListItem, ApplicationReviewStatus, Term } from "@uwdsc/common/types";

function withUpdatedPositionSelection(
  apps: ApplicationListItem[],
  applicationId: string,
  selectionId: string,
  status: ApplicationReviewStatus
): ApplicationListItem[] {
  return apps.map((app) => {
    if (app.id === applicationId) {
      return {
        ...app,
        position_selections: app.position_selections.map((s) =>
          s.id === selectionId ? { ...s, status } : s
        ),
      };
    }
    return app;
  });
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<ApplicationListItem[]>([]);
  const [statusCounts, setStatusCounts] = useState({
    draft: 0,
    submitted: 0,
  });
  const [filteredApplications, setFilteredApplications] = useState<ApplicationListItem[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [positionReview, setPositionReview] = useState<PositionReviewScopeDto | null>(null);
  const [positionReviewUpdatingId, setPositionReviewUpdatingId] = useState<string | null>(null);
  const hasLoadedApplications = useRef(false);

  // Load terms once and default to the active term (or the newest term if none is active)
  useEffect(() => {
    async function fetchTerms() {
      try {
        const termsData = await getAllTerms();
        setTerms(termsData);
        const defaultTerm = termsData.find((t) => t.is_active) ?? termsData[0];
        if (defaultTerm) {
          setSelectedTermId(defaultTerm.id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error("Error fetching terms:", err);
        setError(err instanceof Error ? err.message : "Failed to load terms");
        setLoading(false);
      }
    }
    fetchTerms();
  }, []);

  // Load applications for the selected term
  useEffect(() => {
    if (!selectedTermId) return;
    let ignore = false;

    async function fetchApplications(termId: string) {
      try {
        setListLoading(true);
        const {
          applications: list,
          statusCounts,
          positionReview: pr,
        } = await getAllApplications(termId);
        if (ignore) return;
        setApplications(list);
        setStatusCounts(statusCounts);
        setPositionReview(pr);
        hasLoadedApplications.current = true;
      } catch (err) {
        if (ignore) return;
        console.error("Error fetching applications:", err);
        const message = err instanceof Error ? err.message : "Failed to load applications";
        if (hasLoadedApplications.current) {
          toast.error(message);
        } else {
          setError(message);
        }
      } finally {
        if (!ignore) {
          setListLoading(false);
          setLoading(false);
        }
      }
    }
    fetchApplications(selectedTermId);

    return () => {
      ignore = true;
    };
  }, [selectedTermId]);

  const handleTermChange = (termId: string) => {
    if (termId === selectedTermId) return;
    setSelectedTermId(termId);
    setSelectedId(null);
    setMobileDetailOpen(false);
  };

  // Currently selected application
  const selectedApplication = useMemo(
    () => applications.find((a) => a.id === selectedId) ?? null,
    [applications, selectedId]
  );

  // Handle selection - open sheet on mobile only
  const handleSelect = (id: string) => {
    setSelectedId(id);
    if (isMobile) setMobileDetailOpen(true);
  };

  const handlePositionReviewStatusChange = async (
    selectionId: string,
    status: ApplicationReviewStatus
  ) => {
    if (!selectedApplication) return;
    const selection = selectedApplication.position_selections.find((s) => s.id === selectionId);
    if (!selection || selection.status === status) return;

    try {
      setPositionReviewUpdatingId(selectionId);
      await updatePositionSelectionReviewStatus(selectionId, status);
      setApplications((prev) =>
        withUpdatedPositionSelection(prev, selectedApplication.id, selectionId, status)
      );
      toast.success("Position status updated");
    } catch (err) {
      console.error("Error updating position status:", err);
      toast.error(err instanceof Error ? err.message : "Failed to update position status");
    } finally {
      setPositionReviewUpdatingId(null);
    }
  };

  if (loading) return <ApplicationsLoading />;
  if (error) return <ApplicationsError message={error} />;

  return (
    <div className="mt-8 flex flex-col h-[calc(100vh-130px)]">
      <ApplicationsHeader
        applications={applications}
        statusCounts={statusCounts}
        terms={terms}
        selectedTermId={selectedTermId}
        onTermChange={handleTermChange}
        onFilteredApplicationsChange={setFilteredApplications}
      />

      {/* Master-detail layout */}
      <div
        className={cn(
          "flex gap-4 flex-1 min-h-0 transition-opacity",
          listLoading && "opacity-60 pointer-events-none"
        )}
        aria-busy={listLoading}
      >
        {/* Left panel – application list */}
        <Card className="w-full md:w-[350px] md:min-w-[350px] shrink-0 overflow-hidden p-0">
          <ApplicationList
            applications={filteredApplications}
            selectedId={selectedId}
            onSelect={handleSelect}
          />
        </Card>

        {/* Right panel – detail (desktop only) */}
        <Card className="hidden md:flex flex-1 overflow-hidden p-0">
          <ApplicationDetail
            application={selectedApplication}
            positionReview={positionReview}
            onPositionReviewStatusChange={handlePositionReviewStatusChange}
            positionReviewUpdatingId={positionReviewUpdatingId}
          />
        </Card>

        {/* Mobile detail – Sheet drawer */}
        <Sheet open={mobileDetailOpen} onOpenChange={setMobileDetailOpen}>
          <SheetContent side="bottom" className="md:hidden h-[85vh] p-0 rounded-t-xl">
            <SheetTitle className="sr-only">Application Details</SheetTitle>
            <ApplicationDetail
              application={selectedApplication}
              positionReview={positionReview}
              onPositionReviewStatusChange={handlePositionReviewStatusChange}
              positionReviewUpdatingId={positionReviewUpdatingId}
            />
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
