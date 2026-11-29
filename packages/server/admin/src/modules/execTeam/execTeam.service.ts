import {
  ApiError,
  type ExecAlum,
  type ExecTeamChanges,
  type ExecTeamRoster,
} from "@uwdsc/common/types";
import { roleForPosition } from "@uwdsc/common/constants";
import { teamService } from "@uwdsc/core";
import { ExecTeamRepository } from "./execTeam.repository";
import type { ResolvedExecTeamChange } from "../../types/execTeam";

class ExecTeamService {
  private readonly repository: ExecTeamRepository;

  constructor() {
    this.repository = new ExecTeamRepository();
  }

  async getRoster(): Promise<ExecTeamRoster> {
    try {
      const [team, positions, subteams] = await Promise.all([
        this.repository.getCurrentTeam(),
        this.repository.getPositions(),
        teamService.getSubteams(),
      ]);
      return { team, positions, subteams };
    } catch (error) {
      throw new ApiError(`Failed to get exec team: ${(error as Error).message}`, 500);
    }
  }

  async getAlumni(search?: string): Promise<ExecAlum[]> {
    try {
      return await this.repository.getAlumni(search);
    } catch (error) {
      throw new ApiError(`Failed to get alumni: ${(error as Error).message}`, 500);
    }
  }

  /**
   * Assign positions and retire people, all or nothing. The public team page follows.
   *
   * Presidents only choose a position. The access level always follows from it (see
   * `roleForPosition`), and the subteam comes from the position unless the position has
   * none, in which case the president picks one.
   *
   * A president can never change their own row: another president (or someone with
   * direct database access) has to. This stops a president from locking themselves out
   * by accident, and keeps every change to a president's access in someone else's hands.
   */
  async applyChanges(changes: ExecTeamChanges, actorId: string): Promise<void> {
    const { assign, retire } = changes;
    if (assign.length === 0 && retire.length === 0) return;

    const ids = [...assign.map((a) => a.profile_id), ...retire];
    if (new Set(ids).size !== ids.length) {
      throw new ApiError("Each person can only appear once per save.", 400);
    }
    if (ids.includes(actorId)) {
      throw new ApiError("You can't change your own role. Ask another president.", 403);
    }

    try {
      const [positions, subteams] = await Promise.all([
        this.repository.getPositionsByIds([...new Set(assign.map((a) => a.position_id))]),
        teamService.getSubteams(),
      ]);
      const positionById = new Map(positions.map((p) => [p.id, p]));
      const subteamName = new Map(subteams.map((s) => [s.id, s.name]));

      const resolved: ResolvedExecTeamChange[] = assign.map((a) => {
        const position = positionById.get(a.position_id);
        if (!position) throw new ApiError("Position not found.", 400);

        const subteamId = position.subteam_id ?? a.subteam_id;
        if (subteamId === null || !subteamName.has(subteamId)) {
          throw new ApiError(`Choose a subteam for ${position.name}.`, 400);
        }

        return {
          profile_id: a.profile_id,
          role: roleForPosition({
            is_vp: position.is_vp,
            subteam_name: subteamName.get(subteamId) ?? null,
          }),
          subteam_id: subteamId,
          position_id: position.id,
        };
      });

      for (const profileId of retire) {
        resolved.push({
          profile_id: profileId,
          role: "alum",
          subteam_id: null,
          position_id: null,
        });
      }

      const result = await this.repository.applyUpdates(resolved);
      if (!result.ok) {
        if (result.reason === "no_president") {
          throw new ApiError("The team must keep at least one president.", 400);
        }
        if (result.reason === "no_term") {
          throw new ApiError("Create a term before changing the exec team.", 400);
        }
        throw new ApiError("One or more people were not found.", 404);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(`Failed to update exec team: ${(error as Error).message}`, 500);
    }
  }
}

export const execTeamService = new ExecTeamService();
