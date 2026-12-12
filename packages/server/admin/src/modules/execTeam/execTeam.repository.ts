import { BaseRepository } from "@uwdsc/db/base.repository";
import type { Sql } from "@uwdsc/db/connection";
import type { ExecAlum, ExecPositionOption, ExecTeamMember } from "@uwdsc/common/types";
import type { ResolvedExecTeamChange } from "../../types/execTeam";

const ELEVATED_ROLES = ["exec", "admin", "pres"] as const;

export class ExecTeamRepository extends BaseRepository {
  /**
   * Every exec, VP, and president. The position comes from the person's `org.exec_team`
   * row for the current team term (`org.team_term_id()`, the same term the public team
   * page and recruiting finalize use); access and subteam come from `user_roles`, which
   * is what authorization reads.
   */
  async getCurrentTeam(): Promise<ExecTeamMember[]> {
    return this.sql<ExecTeamMember[]>`
      SELECT
        p.id AS profile_id,
        COALESCE(NULLIF(TRIM(CONCAT_WS(' ', p.first_name, p.last_name)), ''), au.email, 'Unknown')
          AS full_name,
        au.email,
        r.role,
        r.subteam_id,
        st.name AS subteam_name,
        et.position_id,
        ep.name AS position_name,
        m.profile_id IS NOT NULL AS has_paid
      FROM user_roles r
      JOIN profiles p ON p.id = r.id
      JOIN auth.users au ON au.id = r.id
      JOIN org.subteams st ON st.id = r.subteam_id
      LEFT JOIN org.exec_team et
        ON et.profile_id = r.id
       AND et.term_id = org.team_term_id()
      LEFT JOIN org.exec_positions ep ON ep.id = et.position_id
      LEFT JOIN membership.memberships m
        ON m.profile_id = r.id
       AND m.term_id = public.active_term_id()
      WHERE r.role IN ${this.sql(ELEVATED_ROLES)}
      ORDER BY st.id, r.role DESC, p.first_name NULLS LAST, p.last_name NULLS LAST
    `;
  }

  async getPositions(): Promise<ExecPositionOption[]> {
    return this.sql<ExecPositionOption[]>`
      SELECT ep.id, ep.name, ep.is_vp, ep.subteam_id
      FROM org.exec_positions ep
      LEFT JOIN org.subteams st ON st.id = ep.subteam_id
      WHERE st.retired_at IS NULL
      ORDER BY ep.name
    `;
  }

  async getPositionsByIds(ids: number[]): Promise<ExecPositionOption[]> {
    if (ids.length === 0) return [];
    return this.sql<ExecPositionOption[]>`
      SELECT id, name, is_vp, subteam_id
      FROM org.exec_positions
      WHERE id IN ${this.sql(ids)}
    `;
  }

  async getAlumni(search?: string): Promise<ExecAlum[]> {
    const query = search?.trim() ? `%${search.trim()}%` : null;
    return this.sql<ExecAlum[]>`
      SELECT
        p.id AS profile_id,
        COALESCE(NULLIF(TRIM(CONCAT_WS(' ', p.first_name, p.last_name)), ''), au.email, 'Unknown')
          AS full_name,
        au.email
      FROM user_roles r
      JOIN profiles p ON p.id = r.id
      JOIN auth.users au ON au.id = r.id
      WHERE r.role = 'alum'
      ${
        query
          ? this.sql`AND (
              au.email ILIKE ${query} OR
              CONCAT_WS(' ', p.first_name, p.last_name) ILIKE ${query}
            )`
          : this.sql``
      }
      ORDER BY p.first_name NULLS LAST, p.last_name NULLS LAST
    `;
  }

  /**
   * Apply role, subteam, and position changes in one transaction, keeping the current
   * team term's `org.exec_team` rows (the public `/team` page) in step: an elevated person
   * with a position has exactly one row for `org.team_term_id()`, and anyone retired or
   * without a position has none. Rows for other terms are history and are never touched.
   *
   * The exec_team row's subteam is always the position's own, as the
   * `exec_team_position_subteam_fkey` constraint requires. `role` and `subteam_id` on
   * `user_roles` are always written together because the `user_roles_subteam_matches_role`
   * check constraint is evaluated per statement. The `on_role_upsert` trigger mirrors both
   * into Supabase `app_metadata`.
   *
   * The whole transaction is rolled back if there is no term, any profile is missing, or
   * the changes would leave the club with no president.
   */
  async applyUpdates(
    updates: ResolvedExecTeamChange[]
  ): Promise<{ ok: true } | { ok: false; reason: "not_found" | "no_president" | "no_term" }> {
    class Rollback extends Error {
      constructor(readonly reason: "not_found" | "no_president" | "no_term") {
        super(reason);
      }
    }

    try {
      await this.sql.begin(async (txRaw) => {
        const tx = txRaw as unknown as Sql;

        const [term] = await tx<{ id: string | null }[]>`SELECT org.team_term_id() AS id`;
        const termId = term?.id;
        if (!termId) throw new Rollback("no_term");

        for (const u of updates) {
          const updated = await tx`
            UPDATE user_roles
            SET role = ${u.role}, subteam_id = ${u.subteam_id}
            WHERE id = ${u.profile_id}
            RETURNING id
          `;
          if (updated.length === 0) throw new Rollback("not_found");

          if (u.role === "alum" || u.position_id === null || u.subteam_id === null) {
            await tx`
              DELETE FROM org.exec_team
              WHERE profile_id = ${u.profile_id} AND term_id = ${termId}
            `;
            continue;
          }

          await tx`
            INSERT INTO org.exec_team (profile_id, position_id, subteam_id, term_id, photo_url, instagram)
            SELECT ${u.profile_id}, ep.id, ep.subteam_id, ${termId}, prev.photo_url, prev.instagram
            FROM org.exec_positions ep
            LEFT JOIN LATERAL (
              SELECT et.photo_url, et.instagram
              FROM org.exec_team et
              JOIN public.terms t ON t.id = et.term_id
              WHERE et.profile_id = ${u.profile_id} AND et.term_id <> ${termId}
              ORDER BY t.start_date DESC
              LIMIT 1
            ) prev ON true
            WHERE ep.id = ${u.position_id}
            ON CONFLICT (profile_id, term_id) DO UPDATE
              SET position_id = EXCLUDED.position_id,
                  subteam_id = EXCLUDED.subteam_id,
                  updated_at = now()
          `;
        }

        const pres = await tx<{ count: number }[]>`
          SELECT COUNT(*)::int AS count FROM user_roles WHERE role = 'pres'
        `;
        if ((pres[0]?.count ?? 0) === 0) throw new Rollback("no_president");
      });
      return { ok: true };
    } catch (error) {
      if (error instanceof Rollback) return { ok: false, reason: error.reason };
      throw error;
    }
  }
}
