import {
  ApiError,
  type AppQuestion,
  type CreateTermInput,
  type ApplicationReviewStatus,
  type ApplicationListItem,
  type ManagablePosition,
  type QuestionPositionOption,
  type QuestionScope,
  type QuestionUpsertInput,
  type Term,
  type TermScheduleInput,
} from "@uwdsc/common/types";
import { DEFAULT_QUESTION_PLACEHOLDER } from "@uwdsc/common/constants";
import { ApplicationRepository } from "./application.repository";

class ApplicationService {
  private readonly VP_REVIEW_STATUS_SET = new Set<ApplicationReviewStatus>([
    "In Review",
    "Interviewing",
    "Wanted",
    "Not Wanted",
  ]);

  private readonly PRESIDENT_REVIEW_STATUS_SET = new Set<ApplicationReviewStatus>([
    ...this.VP_REVIEW_STATUS_SET,
    "Offer Sent",
    "Accepted Offer",
    "Declined Offer",
    "Rejection Sent",
  ]);
  private readonly repository: ApplicationRepository;

  constructor() {
    this.repository = new ApplicationRepository();
  }

  private canAccessPosition(scope: QuestionScope, positionId: number | null): boolean {
    if (scope.isPresident) return true;
    if (positionId === null) return false;
    return scope.vpPositionIds.includes(positionId);
  }

  /**
   * Get all applications (draft and submitted) for a term with full details (admin only).
   * Defaults to the active term when no termId is given.
   */
  async getAllApplications(termId?: string): Promise<ApplicationListItem[]> {
    try {
      return await this.repository.getAllApplicationsDetails(termId);
    } catch (error) {
      throw new ApiError(`Failed to get all applications: ${(error as Error).message}`, 500);
    }
  }

  async getApplicationCounts(termId?: string): Promise<{
    draft: number;
    submitted: number;
  }> {
    try {
      return await this.repository.countApplications(termId);
    } catch (error) {
      throw new ApiError(`Failed to get application counts: ${(error as Error).message}`, 500);
    }
  }

  private async canAccessApplication(scope: QuestionScope, applicationId: string) {
    if (scope.isPresident) return true;
    return this.repository.canAccessApplicationByPositionIds(
      applicationId,
      scope.vpPositionIds
    );
  }

  async updatePositionStatus(
    scope: QuestionScope,
    selectionId: string,
    status: ApplicationReviewStatus
  ): Promise<void> {
    const row = await this.repository.getPositionSelectionRow(selectionId);
    if (!row) {
      throw new ApiError("Position selection not found", 404);
    }

    const canAccess = await this.canAccessApplication(scope, row.application_id);
    if (!canAccess) throw new ApiError("You do not have access to this application", 403);

    const allowedStatuses = scope.isPresident
      ? this.PRESIDENT_REVIEW_STATUS_SET
      : this.VP_REVIEW_STATUS_SET;

    if (!allowedStatuses.has(status)) throw new ApiError("Invalid status", 400);

    if (!scope.isPresident && !scope.vpPositionIds.includes(row.position_id)) {
      throw new ApiError("You cannot update this position", 403);
    }

    if (!this.VP_REVIEW_STATUS_SET.has(row.status)) {
      throw new ApiError(
        "This selection is past VP review; update it from Hiring instead",
        400
      );
    }

    try {
      const updated = await this.repository.updatePositionSelectionStatus(selectionId, status);
      if (!updated) throw new ApiError("Position selection not found", 404);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        `Failed to update position review status: ${(error as Error).message}`,
        500
      );
    }
  }

  /**
   * List every exec position (excluding Presidents) with its current
   * application-availability. President-only; callers must already have
   * enforced `scope.isPresident` via the withPresAccess guard.
   */
  async getManagablePositions(): Promise<ManagablePosition[]> {
    try {
      return await this.repository.getManagablePositions();
    } catch (error) {
      throw new ApiError(`Failed to get managable positions: ${(error as Error).message}`, 500);
    }
  }

  /**
   * Open a position for applications. Idempotent (upsert), so re-opening a
   * previously-closed role reuses its existing apa id instead of erroring.
   */
  async openAvailablePosition(execPositionId: number): Promise<{ id: number }> {
    try {
      return await this.repository.openAvailablePosition(execPositionId);
    } catch (error) {
      throw new ApiError(
        `Failed to open position for applications: ${(error as Error).message}`,
        500
      );
    }
  }

  /**
   * Close a position for applications. This is a soft close (`is_open =
   * false`), not a delete, so it never disturbs applicants who already
   * selected the role -- their `application_position_selections` and the
   * role's `position_questions` are left exactly as they were. The role just
   * stops appearing as an option for new applicants going forward.
   *
   * Only affects the external application. Returning-exec role preferences
   * reference `org.exec_positions` directly and are intentionally unaffected.
   */
  async closeAvailablePosition(availableId: number): Promise<void> {
    try {
      const closed = await this.repository.closeAvailablePosition(availableId);
      if (!closed) throw new ApiError("Position not found", 404);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        `Failed to close available position: ${(error as Error).message}`,
        500
      );
    }
  }

  /**
   * Update the active term's application schedule. President-only; callers
   * must already have enforced `scope.isPresident` via the withPresAccess
   * guard. Throws 404 if there is no active term.
   */
  async updateActiveTermSchedule(input: TermScheduleInput): Promise<Term> {
    try {
      const updated = await this.repository.updateActiveTermSchedule(input);
      if (!updated) throw new ApiError("No active term to update", 404);
      return updated;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(`Failed to update term schedule: ${(error as Error).message}`, 500);
    }
  }

  /**
   * Create a term. The active flag is re-synced first: the insert trigger sets
   * `is_active` from the new term's window, and a stale active term would make
   * that insert violate `terms_at_most_one_active`. Throws 409 for a duplicate
   * code or a window that overlaps an existing term.
   */
  async createTerm(input: CreateTermInput): Promise<Term> {
    try {
      if (await this.repository.findTermByCode(input.code)) {
        throw new ApiError(`Term ${input.code} already exists`, 409);
      }
      const overlapping = await this.repository.findOverlappingTerm(
        input.start_date,
        input.end_date
      );
      if (overlapping) {
        throw new ApiError(`Dates overlap the existing term ${overlapping.code}`, 409);
      }

      await this.repository.refreshActiveTerm();
      return await this.repository.createTerm(input);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const code = (error as { code?: string }).code;
      if (code === "23505" || code === "23P01") {
        throw new ApiError("Term code or dates conflict with an existing term", 409);
      }
      throw new ApiError(`Failed to create term: ${(error as Error).message}`, 500);
    }
  }

  /** Re-sync `is_active` with the current date. Returns the active term, if any. */
  async refreshActiveTerm(): Promise<Term | null> {
    try {
      return await this.repository.refreshActiveTerm();
    } catch (error) {
      throw new ApiError(`Failed to refresh active term: ${(error as Error).message}`, 500);
    }
  }

  async getQuestionsForScope(scope: QuestionScope): Promise<AppQuestion[]> {
    const allQuestions = await this.repository.getAllQuestions();
    if (scope.isPresident) return allQuestions.map((q) => ({ ...q, can_edit: true }));

    return allQuestions.map((q) => ({
      ...q,
      can_edit: q.position_id !== null && scope.vpPositionIds.includes(q.position_id),
    }));
  }

  async getPositionOptionsForScope(scope: QuestionScope): Promise<QuestionPositionOption[]> {
    return this.repository.getPositionOptions(scope);
  }

  async createQuestion(scope: QuestionScope, data: QuestionUpsertInput): Promise<AppQuestion> {
    if (!this.canAccessPosition(scope, data.position_id)) {
      throw new ApiError("You can only create questions for your VP position scope", 403);
    }
    try {
      return await this.repository.createQuestion({
        ...data,
        placeholder: data.placeholder?.trim() || DEFAULT_QUESTION_PLACEHOLDER,
      });
    } catch (error) {
      throw new ApiError(
        `Failed to create application question: ${(error as Error).message}`,
        500
      );
    }
  }

  async updateQuestion(
    scope: QuestionScope,
    positionQuestionId: number,
    data: QuestionUpsertInput
  ): Promise<AppQuestion | null> {
    const linkedPositionId =
      await this.repository.getPositionQuestionPositionId(positionQuestionId);
    if (linkedPositionId === null || !this.canAccessPosition(scope, linkedPositionId)) {
      throw new ApiError("You do not have access to this question", 403);
    }

    if (!this.canAccessPosition(scope, data.position_id)) {
      throw new ApiError("You can only assign questions to your VP position scope", 403);
    }

    try {
      return await this.repository.updateQuestion(positionQuestionId, data);
    } catch (error) {
      throw new ApiError(
        `Failed to update application question: ${(error as Error).message}`,
        500
      );
    }
  }

  async deleteQuestion(scope: QuestionScope, positionQuestionId: number): Promise<boolean> {
    const linkedPositionId =
      await this.repository.getPositionQuestionPositionId(positionQuestionId);
    if (linkedPositionId === null || !this.canAccessPosition(scope, linkedPositionId)) {
      throw new ApiError("You do not have access to this question", 403);
    }

    try {
      return await this.repository.deleteQuestion(positionQuestionId);
    } catch (error) {
      throw new ApiError(
        `Failed to delete application question: ${(error as Error).message}`,
        500
      );
    }
  }
}

export const applicationService = new ApplicationService();
