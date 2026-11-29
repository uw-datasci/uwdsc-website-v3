import type {
  ApplicationInputType,
  ApplicationReviewStatus,
  ApplicationStatus,
} from "../shared/enums";

// ==========================================
//  Row-level types (1:1 with DB tables)
// ==========================================

/** Mirrors application_positions_available table */
export interface ApplicationPositionAvailable {
  id: string;
  position_id: string;
}

/** Mirrors questions table */
export interface Question {
  id: string;
  question_text: string;
  type: ApplicationInputType;
  max_length: number | null;
  placeholder: string | null;
  help_text: string | null;
  created_at: string;
}

/** Mirrors position_questions bridge table. position_id is null for general questions. */
export interface PositionQuestion {
  id: string;
  position_id: string | null;
  question_id: string;
  sort_order: number;
}

/** Mirrors applications table */
export interface Application {
  id: string;
  profile_id: string;
  term_id: string;
  resume_url: string | null;
  full_name: string;
  major: string | null;
  year_of_study: string | null;
  personal_email: string | null;
  location: string | null;
  club_experience: boolean | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  status: ApplicationStatus;
  submitted_at: string;
}

/** Mirrors application_position_selections table. priority is 1-3. */
export interface ApplicationPositionSelection {
  id: string;
  application_id: string;
  position_id: string;
  priority: number;
  status: ApplicationReviewStatus;
}

/** Mirrors answers table */
export interface Answer {
  id: string;
  application_id: string;
  question_id: string;
  answer_text: string;
}

// ==========================================
//  Composite types
// ==========================================

/** Question with sort_order from position_questions bridge */
export interface QuestionWithSortOrder extends Question {
  sort_order: number;
  position_id: string | null;
}

/** Position (application_positions_available + exec_position) with its questions */
export interface PositionWithQuestions {
  id: string;
  position_id: string;
  name: string;
  questions: QuestionWithSortOrder[];
}

/** Application with position selections and answers */
export interface ApplicationWithDetails extends Application {
  position_selections: ApplicationPositionSelection[];
  answers: Answer[];
}

/** Position selection with position name (for admin review) */
export interface PositionSelectionWithName extends ApplicationPositionSelection {
  position_name: string;
}

/** Answer with question text (for admin review) */
export interface AnswerWithQuestion extends Answer {
  question_text: string;
  /** Position names this question is scoped to; empty for general questions. */
  position_names: string[];
}

/** Full application data for admin list/detail view */
export interface ApplicationListItem extends Application {
  position_selections: PositionSelectionWithName[];
  answers: AnswerWithQuestion[];
}

/**
 * Every exec position (excluding Presidents) joined against
 * application_positions_available, for the President-only positions
 * management dashboard. `available_id` is null when the position is
 * not currently open for applications.
 */
export interface ManagablePosition {
  exec_position_id: number;
  name: string;
  is_vp: boolean;
  subteam_name: string | null;
  available_id: number | null;
  is_available: boolean;
}

/**
 * Payload for updating the active term's application schedule from
 * `/applications/settings`. The soft deadline is display-only (countdown,
 * due-date pill); the hard deadline gates the apply page and every
 * application API. Null returning exec dates keep that form closed.
 */
export interface TermScheduleInput {
  application_release_date: string;
  application_soft_deadline: string;
  application_hard_deadline: string;
  returning_exec_release_date: string | null;
  returning_exec_deadline: string | null;
}

/**
 * Payload for creating a term from `/applications/settings`. Application and
 * returning exec dates are set later from the schedule card once it's active.
 */
export interface CreateTermInput {
  code: string;
  start_date: string;
  end_date: string;
}
