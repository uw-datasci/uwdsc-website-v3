import type { ApplicationReviewStatus } from "../shared/enums";

export type HiringSource = "application" | "returning_exec";

/** A position selection enriched with VP/subteam info for the hiring dashboard */
export interface HiringPositionSelection {
  id: string;
  application_id: string;
  position_id: string;
  priority: number;
  status: ApplicationReviewStatus;
  position_name: string;
  is_vp: boolean;
  subteam_name: string | null;
  source: HiringSource;
}

/** An applicant row for the hiring dashboard */
export interface HiringApplicant {
  id: string;
  profile_id: string;
  full_name: string;
  email: string | null;
  personal_email: string | null;
  submitted_at: string;
  position_selections: HiringPositionSelection[];
  source: HiringSource;
}
