import { BaseRepository } from "@uwdsc/db/base.repository";
import type { CreateTermInput, Term } from "@uwdsc/common/types";

const TERM_COLUMNS = `id, code, COALESCE(id = public.active_term_id(), false) AS is_active,
  application_release_date, application_soft_deadline, application_hard_deadline,
  start_date, end_date, onboarding_due_date, created_at`;

export class TermRepository extends BaseRepository {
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
}
