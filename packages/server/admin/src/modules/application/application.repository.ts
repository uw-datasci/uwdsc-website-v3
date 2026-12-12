import { BaseRepository } from "@uwdsc/db/base.repository";
import type { Sql } from "@uwdsc/db/connection";
import type {
  Application,
  ApplicationReviewStatus,
  PositionSelectionWithName,
  AnswerWithQuestion,
  ApplicationListItem,
  AppQuestion,
  CreateTermInput,
  ManagablePosition,
  QuestionPositionOption,
  QuestionScope,
  QuestionUpsertInput,
  Term,
  TermScheduleInput,
} from "@uwdsc/common/types";

const TERM_COLUMNS = `id, code, is_active, application_release_date,
  application_soft_deadline, application_hard_deadline,
  start_date, end_date, onboarding_due_date,
  returning_exec_release_date, returning_exec_deadline, created_at`;

export class ApplicationRepository extends BaseRepository {
  private mapApplicationsWithDetails(
    applications: Application[],
    selections: (PositionSelectionWithName & { application_id: string })[],
    answers: (AnswerWithQuestion & { application_id: string })[]
  ): ApplicationListItem[] {
    const selectionsMap = new Map<string, PositionSelectionWithName[]>();
    for (const sel of selections) {
      const list = selectionsMap.get(sel.application_id) ?? [];
      list.push(sel);
      selectionsMap.set(sel.application_id, list);
    }

    const answersMap = new Map<string, AnswerWithQuestion[]>();
    for (const ans of answers) {
      const list = answersMap.get(ans.application_id) ?? [];
      list.push(ans);
      answersMap.set(ans.application_id, list);
    }

    return applications.map((app) => ({
      ...app,
      position_selections: selectionsMap.get(app.id) ?? [],
      answers: answersMap.get(app.id) ?? [],
    }));
  }

  /** Scopes application queries to one term, defaulting to the active term. */
  private applicationTermCondition(termId?: string) {
    return termId
      ? this.sql`term_id = ${termId}`
      : this.sql`term_id = (SELECT id FROM public.terms WHERE is_active = true LIMIT 1)`;
  }

  /** Draft/submitted counts for one term (defaults to the active term). */
  async countApplications(termId?: string): Promise<{
    draft: number;
    submitted: number;
  }> {
    const [row] = await this.sql<{ draft: number; submitted: number }[]>`
      SELECT
        COUNT(*) FILTER (WHERE status = 'draft')::int AS draft,
        COUNT(*) FILTER (WHERE status = 'submitted')::int AS submitted
      FROM hiring.applications
      WHERE ${this.applicationTermCondition(termId)}
    `;
    return row ?? { draft: 0, submitted: 0 };
  }

  /**
   * Get all applications (draft and submitted) for one term (defaults to the active term)
   * with position selections (incl. names) and answers (incl. question text).
   */
  async getAllApplicationsDetails(termId?: string): Promise<ApplicationListItem[]> {
    const applications = await this.sql<Application[]>`
      SELECT
        id,
        profile_id,
        term_id,
        full_name,
        major,
        year_of_study,
        personal_email,
        location,
        club_experience,
        linkedin_url,
        github_url,
        portfolio_url,
        status,
        submitted_at
      FROM hiring.applications
      WHERE ${this.applicationTermCondition(termId)}
      ORDER BY submitted_at DESC NULLS LAST, full_name ASC
    `;

    if (applications.length === 0) return [];

    const applicationIds = applications.map((a) => a.id);

    // 2. Get all position selections with position names
    const selections = await this.sql<
      (PositionSelectionWithName & { application_id: string })[]
    >`
      SELECT
        aps.id,
        aps.application_id,
        aps.position_id,
        aps.priority,
        aps.status,
        ep.name AS position_name
      FROM hiring.application_position_selections aps
      JOIN hiring.application_positions_available apa ON aps.position_id = apa.id
      JOIN org.exec_positions ep ON apa.position_id = ep.id
      WHERE aps.application_id IN ${this.sql(applicationIds)}
      ORDER BY aps.priority
    `;

    // 3. Get all answers with question text
    const answers = await this.sql<(AnswerWithQuestion & { application_id: string })[]>`
      SELECT
        a.id,
        a.application_id,
        a.question_id,
        a.answer_text,
        q.question_text,
        COALESCE(
          ARRAY_AGG(DISTINCT ep.name) FILTER (WHERE pq.position_id IS NOT NULL),
          '{}'::text[]
        ) AS position_names
      FROM hiring.answers a
      JOIN hiring.questions q ON a.question_id = q.id
      LEFT JOIN hiring.position_questions pq ON pq.question_id = a.question_id
      LEFT JOIN hiring.application_position_selections aps
        ON aps.application_id = a.application_id
       AND aps.position_id = pq.position_id
      LEFT JOIN hiring.application_positions_available apa ON apa.id = aps.position_id
      LEFT JOIN org.exec_positions ep ON ep.id = apa.position_id
      WHERE a.application_id IN ${this.sql(applicationIds)}
      GROUP BY
        a.id,
        a.application_id,
        a.question_id,
        a.answer_text,
        q.question_text
    `;

    return this.mapApplicationsWithDetails(applications, selections, answers);
  }

  async canAccessApplicationByPositionIds(
    applicationId: string,
    positionIds: readonly number[]
  ): Promise<boolean> {
    if (positionIds.length === 0) return false;

    const rows = await this.sql<{ id: string }[]>`
      SELECT a.id
      FROM hiring.applications a
      JOIN hiring.application_position_selections aps ON aps.application_id = a.id
      WHERE a.id = ${applicationId}
        AND aps.position_id IN ${this.sql(positionIds)}
      LIMIT 1
    `;
    return rows.length > 0;
  }

  async getPositionSelectionRow(selectionId: string): Promise<{
    application_id: string;
    position_id: number;
    status: ApplicationReviewStatus;
  } | null> {
    const [row] = await this.sql<
      {
        application_id: string;
        position_id: number;
        status: ApplicationReviewStatus;
      }[]
    >`
      SELECT application_id, position_id, status
      FROM hiring.application_position_selections
      WHERE id = ${selectionId}
    `;
    return row ?? null;
  }

  async updatePositionSelectionStatus(
    selectionId: string,
    status: ApplicationReviewStatus
  ): Promise<boolean> {
    const updated = await this.sql<{ id: string }[]>`
      UPDATE hiring.application_position_selections
      SET status = ${status}
      WHERE id = ${selectionId}
      RETURNING id
    `;
    return updated.length > 0;
  }

  async getPositionOptions(scope: QuestionScope): Promise<QuestionPositionOption[]> {
    if (scope.isPresident) {
      return this.sql<QuestionPositionOption[]>`
        SELECT
          apa.id,
          ep.name
        FROM hiring.application_positions_available apa
        JOIN org.exec_positions ep ON apa.position_id = ep.id
        LEFT JOIN org.subteams st ON st.id = ep.subteam_id
        WHERE st.name IS DISTINCT FROM 'Presidents'
          AND apa.is_open = true
        ORDER BY ep.name ASC
      `;
    }

    if (scope.vpPositionIds.length === 0) return [];

    return this.sql<QuestionPositionOption[]>`
      SELECT
        apa.id,
        ep.name
      FROM hiring.application_positions_available apa
      JOIN org.exec_positions ep ON apa.position_id = ep.id
      LEFT JOIN org.subteams st ON st.id = ep.subteam_id
      WHERE apa.id IN ${this.sql(scope.vpPositionIds)}
        AND st.name IS DISTINCT FROM 'Presidents'
        AND apa.is_open = true
      ORDER BY ep.name ASC
    `;
  }

  /**
   * All exec positions (excluding Presidents) joined against
   * application_positions_available, for the President-only positions
   * management dashboard. `is_available` reflects `apa.is_open` (false for a
   * role that has never been opened, since the LEFT JOIN then yields NULL).
   */
  async getManagablePositions(): Promise<ManagablePosition[]> {
    return this.sql<ManagablePosition[]>`
      SELECT
        ep.id AS exec_position_id,
        ep.name,
        ep.is_vp,
        st.name AS subteam_name,
        apa.id AS available_id,
        COALESCE(apa.is_open, false) AS is_available
      FROM org.exec_positions ep
      LEFT JOIN org.subteams st ON st.id = ep.subteam_id
      LEFT JOIN hiring.application_positions_available apa ON apa.position_id = ep.id
      WHERE st.name IS DISTINCT FROM 'Presidents'
      ORDER BY st.name NULLS LAST, ep.is_vp DESC, ep.name ASC
    `;
  }

  /**
   * Open a position for applications. Idempotent: a role that already has an
   * apa row (even a previously-closed one) is flipped back to open in place,
   * reusing the same id so existing question assignments and any historical
   * selections keep pointing at it.
   */
  async openAvailablePosition(execPositionId: number): Promise<{ id: number }> {
    const [row] = await this.sql<{ id: number }[]>`
      INSERT INTO hiring.application_positions_available (position_id, is_open)
      VALUES (${execPositionId}, true)
      ON CONFLICT (position_id) DO UPDATE SET is_open = true
      RETURNING id
    `;
    if (!row) throw new Error("Failed to open position for applications");
    return row;
  }

  /**
   * Close a position for applications. This flips `is_open` rather than
   * deleting the row, so submitted `application_position_selections` and
   * `position_questions` assignments for this role are untouched, and only
   * affects the external application -- returning-exec role preferences
   * reference `org.exec_positions` directly and are intentionally unaffected.
   */
  async closeAvailablePosition(availableId: number): Promise<boolean> {
    const updated = await this.sql<{ id: number }[]>`
      UPDATE hiring.application_positions_available
      SET is_open = false
      WHERE id = ${availableId}
      RETURNING id
    `;
    return updated.length > 0;
  }

  /**
   * Update the active term's application schedule (release date, soft
   * deadline, hard deadline) and returning exec form window. Returns the persisted row -- the
   * `sync_terms_hard_deadline` trigger may clamp the hard deadline up to
   * `soft + 15 minutes`, so callers should trust the return value over the
   * input. Returns null if there is no active term.
   */
  async updateActiveTermSchedule(data: TermScheduleInput): Promise<Term | null> {
    const [row] = await this.sql<Term[]>`
      UPDATE public.terms
      SET application_release_date  = ${data.application_release_date},
          application_soft_deadline = ${data.application_soft_deadline},
          application_hard_deadline = ${data.application_hard_deadline},
          returning_exec_release_date = ${data.returning_exec_release_date},
          returning_exec_deadline = ${data.returning_exec_deadline}
      WHERE is_active = true
      RETURNING id, code, is_active, application_release_date,
                application_soft_deadline, application_hard_deadline,
                start_date, end_date, onboarding_due_date,
                returning_exec_release_date, returning_exec_deadline, created_at
    `;
    return row ?? null;
  }

  async findTermByCode(code: string): Promise<Term | null> {
    const [row] = await this.sql<Term[]>`
      SELECT ${this.sql.unsafe(TERM_COLUMNS)}
      FROM public.terms
      WHERE code = ${code}
      LIMIT 1
    `;
    return row ?? null;
  }

  /** First term whose inclusive [start_date, end_date] window overlaps the given one. */
  async findOverlappingTerm(startDate: string, endDate: string): Promise<Term | null> {
    const [row] = await this.sql<Term[]>`
      SELECT ${this.sql.unsafe(TERM_COLUMNS)}
      FROM public.terms
      WHERE tstzrange(start_date, end_date, '[]')
            && tstzrange(${startDate}::timestamptz, ${endDate}::timestamptz, '[]')
      ORDER BY start_date
      LIMIT 1
    `;
    return row ?? null;
  }

  async createTerm(data: CreateTermInput): Promise<Term> {
    const [row] = await this.sql<Term[]>`
      INSERT INTO public.terms (code, start_date, end_date)
      VALUES (${data.code}, ${data.start_date}, ${data.end_date})
      RETURNING ${this.sql.unsafe(TERM_COLUMNS)}
    `;
    return row!;
  }

  /**
   * Re-sync `is_active` with each term's date window. The
   * `terms_sync_is_active_from_window` trigger only runs on writes, so a term
   * stays active past its end date (and the next never turns on) until its row
   * is touched. Stale terms are deactivated before the current one is
   * activated so `terms_at_most_one_active` is never violated mid-transaction.
   * Returns the now-active term, or null if no term covers today.
   */
  async refreshActiveTerm(): Promise<Term | null> {
    return this.sql.begin(async (txRaw) => {
      const tx = txRaw as unknown as Sql;
      await tx`
        UPDATE public.terms
        SET is_active = false
        WHERE is_active AND NOT (start_date <= now() AND now() <= end_date)
      `;
      await tx`
        UPDATE public.terms
        SET is_active = true
        WHERE NOT is_active AND start_date <= now() AND now() <= end_date
      `;
      const [row] = await tx<Term[]>`
        SELECT ${tx.unsafe(TERM_COLUMNS)}
        FROM public.terms
        WHERE is_active = true
        LIMIT 1
      `;
      return row ?? null;
    });
  }

  async getAllQuestions(): Promise<AppQuestion[]> {
    return this.sql<AppQuestion[]>`
      SELECT
        pq.id AS position_question_id,
        q.id AS question_id,
        pq.position_id,
        ep.name AS position_name,
        false AS can_edit,
        q.question_text,
        q.type,
        q.max_length,
        q.placeholder,
        q.help_text,
        pq.sort_order,
        q.created_at
      FROM hiring.position_questions pq
      JOIN hiring.questions q ON q.id = pq.question_id
      LEFT JOIN hiring.application_positions_available apa ON apa.id = pq.position_id
      LEFT JOIN org.exec_positions ep ON ep.id = apa.position_id
      ORDER BY ep.name NULLS LAST, pq.sort_order ASC, q.created_at ASC
    `;
  }

  async getPositionQuestionPositionId(positionQuestionId: number): Promise<number | null> {
    const rows = await this.sql<{ position_id: number | null }[]>`
      SELECT position_id
      FROM hiring.position_questions
      WHERE id = ${positionQuestionId}
      LIMIT 1
    `;
    return rows[0]?.position_id ?? null;
  }

  async createQuestion(data: QuestionUpsertInput): Promise<AppQuestion> {
    const createdQuestion = await this.sql<{ id: number; created_at: string }[]>`
      INSERT INTO hiring.questions (
        question_text,
        type,
        max_length,
        placeholder,
        help_text
      ) VALUES (
        ${data.question_text},
        ${data.type},
        ${data.max_length ?? null},
        ${data.placeholder ?? null},
        ${data.help_text ?? null}
      )
      RETURNING id, created_at
    `;
    const question = createdQuestion[0];
    if (!question) throw new Error("Failed to create question");

    const insertedPq = await this.sql<{ id: number }[]>`
      INSERT INTO hiring.position_questions (position_id, question_id, sort_order)
      VALUES (${data.position_id}, ${question.id}, ${data.sort_order})
      RETURNING id
    `;
    const positionQuestionId = insertedPq[0]?.id;
    if (!positionQuestionId) {
      throw new Error("Failed to create position_questions row");
    }

    const full = await this.sql<AppQuestion[]>`
      SELECT
        pq.id AS position_question_id,
        q.id AS question_id,
        pq.position_id,
        ep.name AS position_name,
        q.question_text,
        q.type,
        q.max_length,
        q.placeholder,
        q.help_text,
        pq.sort_order,
        q.created_at
      FROM hiring.position_questions pq
      JOIN hiring.questions q ON q.id = pq.question_id
      LEFT JOIN hiring.application_positions_available apa ON apa.id = pq.position_id
      LEFT JOIN org.exec_positions ep ON ep.id = apa.position_id
      WHERE pq.id = ${positionQuestionId}
      LIMIT 1
    `;
    const record = full[0];
    if (!record) throw new Error("Failed to load created question");
    return record;
  }

  async updateQuestion(
    positionQuestionId: number,
    data: QuestionUpsertInput
  ): Promise<AppQuestion | null> {
    const pqRows = await this.sql<{ question_id: number }[]>`
      SELECT question_id
      FROM hiring.position_questions
      WHERE id = ${positionQuestionId}
      LIMIT 1
    `;
    const pqRow = pqRows[0];
    if (!pqRow) return null;

    await this.sql`
      UPDATE hiring.questions
      SET
        question_text = ${data.question_text},
        type = ${data.type},
        max_length = ${data.max_length ?? null},
        placeholder = ${data.placeholder ?? null},
        help_text = ${data.help_text ?? null}
      WHERE id = ${pqRow.question_id}
    `;

    await this.sql`
      UPDATE hiring.position_questions
      SET
        position_id = ${data.position_id},
        sort_order = ${data.sort_order}
      WHERE id = ${positionQuestionId}
    `;

    const full = await this.sql<AppQuestion[]>`
      SELECT
        pq.id AS position_question_id,
        q.id AS question_id,
        pq.position_id,
        ep.name AS position_name,
        q.question_text,
        q.type,
        q.max_length,
        q.placeholder,
        q.help_text,
        pq.sort_order,
        q.created_at
      FROM hiring.position_questions pq
      JOIN hiring.questions q ON q.id = pq.question_id
      LEFT JOIN hiring.application_positions_available apa ON apa.id = pq.position_id
      LEFT JOIN org.exec_positions ep ON ep.id = apa.position_id
      WHERE pq.id = ${positionQuestionId}
      LIMIT 1
    `;
    return full[0] ?? null;
  }

  async deleteQuestion(positionQuestionId: number): Promise<boolean> {
    const pqRows = await this.sql<{ question_id: number }[]>`
      SELECT question_id
      FROM hiring.position_questions
      WHERE id = ${positionQuestionId}
      LIMIT 1
    `;
    const pqRow = pqRows[0];
    if (!pqRow) return false;

    const deleted = await this.sql`
      DELETE FROM hiring.questions
      WHERE id = ${pqRow.question_id}
      RETURNING id
    `;
    return deleted.length > 0;
  }
}
