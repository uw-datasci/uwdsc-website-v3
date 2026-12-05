import { BaseRepository } from "@uwdsc/db/base.repository";
import type { Sql } from "@uwdsc/db/connection";
import type { ExecAlum, ExecPositionOption, ExecTeamMember } from "@uwdsc/common/types";
import type { ResolvedExecTeamChange } from "../../types/execTeam";

const ELEVATED_ROLES = ["exec", "admin", "pres"] as const;

export class ExecTeamRepository extends BaseRepository {
  /**
   * Every exec, VP, and president. The position comes from the person's latest
   * `org.exec_team` row (the same pick as onboarding.repository.ts); access and
   * subteam come from `user_roles`, which is what authorization reads.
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
      LEFT JOIN LATERAL (
        SELECT position_id
        FROM org.exec_team
        WHERE profile_id = r.id
        ORDER BY updated_at DESC, created_at DESC
        LIMIT 1
      ) et ON true
      LEFT JOIN org.exec_positions ep ON ep.id = et.position_id
      LEFT JOIN membership.memberships m
        ON m.profile_id = r.id
       AND m.term_id = (SELECT id FROM public.terms WHERE is_active = true LIMIT 1)
      WHERE r.role IN ${this.sql(ELEVATED_ROLES)}
      ORDER BY st.id, r.role DESC, p.first_name NULLS LAST, p.last_name NULLS LAST
    `;
  }

  async getPositions(): Promise<ExecPositionOption[]> {
    return this.sql<ExecPositionOption[]>`
      SELECT id, name, is_vp, subteam_id
      FROM org.exec_positions
      ORDER BY name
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
   * Apply role, subteam, and position changes in one transaction, keeping the public
   * `/team` page (`org.exec_team`) in step: an elevated person with a position has
   * exactly one exec_team row, and anyone retired or without a position has none.
   *
   * `role` and `subteam_id` are always written together because the
   * `user_roles_subteam_matches_role` check constraint is evaluated per statement.
   * The `on_role_upsert` trigger mirrors both into Supabase `app_metadata`.
   *
   * The whole transaction is rolled back if any profile is missing or the changes
   * would leave the club with no president.
   */
  async applyUpdates(
    updates: ResolvedExecTeamChange[]
  ): Promise<{ ok: true } | { ok: false; reason: "not_found" | "no_president" }> {
    class Rollback extends Error {
      constructor(readonly reason: "not_found" | "no_president") {
        super(reason);
      }
    }

    try {
      await this.sql.begin(async (txRaw) => {
        const tx = txRaw as unknown as Sql;

        for (const u of updates) {
          const updated = await tx`
            UPDATE user_roles
            SET role = ${u.role}, subteam_id = ${u.subteam_id}
            WHERE id = ${u.profile_id}
            RETURNING id
          `;
          if (updated.length === 0) throw new Rollback("not_found");

          if (u.role === "alum" || u.position_id === null || u.subteam_id === null) {
            await tx`DELETE FROM org.exec_team WHERE profile_id = ${u.profile_id}`;
            continue;
          }

          const latest = await tx<{ id: number }[]>`
            SELECT id FROM org.exec_team
            WHERE profile_id = ${u.profile_id}
            ORDER BY updated_at DESC, created_at DESC
            LIMIT 1
          `;
          const keepId = latest[0]?.id;

          if (keepId === undefined) {
            await tx`
              INSERT INTO org.exec_team (profile_id, position_id, subteam_id)
              VALUES (${u.profile_id}, ${u.position_id}, ${u.subteam_id})
            `;
          } else {
            await tx`
              UPDATE org.exec_team
              SET position_id = ${u.position_id}, subteam_id = ${u.subteam_id}, updated_at = now()
              WHERE id = ${keepId}
            `;
            await tx`
              DELETE FROM org.exec_team
              WHERE profile_id = ${u.profile_id} AND id <> ${keepId}
            `;
          }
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
