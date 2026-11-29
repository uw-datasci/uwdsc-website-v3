import type {
  ElevatedRole,
  ExecPositionOption,
  ExecTeamMember,
  SubteamOption,
} from "@uwdsc/common/types";
import { roleForPosition } from "@uwdsc/common/constants";

export const ACCESS_LABELS: Record<ElevatedRole, string> = {
  pres: "President",
  admin: "VP (admin)",
  exec: "Exec",
};

export interface PositionFieldValues {
  positionId: number | null;
  subteamId: number | null;
}

export interface ResolvedPosition {
  position: ExecPositionOption;
  subteamId: number;
  subteamName: string;
  role: ElevatedRole;
}

/**
 * What a position choice works out to: its subteam (from the position, or the chosen
 * one when the position has none) and the access level it grants. `null` until the
 * choice is complete. Mirrors the server's resolution in execTeam.service.ts.
 */
export function resolvePosition(
  values: PositionFieldValues,
  positions: ExecPositionOption[],
  subteams: SubteamOption[]
): ResolvedPosition | null {
  const position = positions.find((p) => p.id === values.positionId);
  if (!position) return null;

  const subteamId = position.subteam_id ?? values.subteamId;
  const subteam = subteams.find((s) => s.id === subteamId);
  if (!subteam) return null;

  return {
    position,
    subteamId: subteam.id,
    subteamName: subteam.name,
    role: roleForPosition({ is_vp: position.is_vp, subteam_name: subteam.name }),
  };
}

/** Positions grouped under their subteam for the picker; unscoped positions go last. */
export function groupPositionsBySubteam(
  positions: ExecPositionOption[],
  subteams: SubteamOption[]
): { label: string; positions: ExecPositionOption[] }[] {
  const groups = subteams
    .map((s) => ({ label: s.name, positions: positions.filter((p) => p.subteam_id === s.id) }))
    .filter((g) => g.positions.length > 0);
  const unscoped = positions.filter((p) => p.subteam_id === null);
  return unscoped.length > 0
    ? [...groups, { label: "Any subteam", positions: unscoped }]
    : groups;
}

/** Group the team by subteam, in the subteam list's order (Presidents first, as seeded). */
export function groupTeamBySubteam(
  team: ExecTeamMember[],
  subteams: SubteamOption[]
): { subteam: SubteamOption; members: ExecTeamMember[] }[] {
  const order = new Map(subteams.map((s, i) => [s.id, i]));
  const groups = new Map<number, { subteam: SubteamOption; members: ExecTeamMember[] }>();

  for (const member of team) {
    let group = groups.get(member.subteam_id);
    if (!group) {
      group = { subteam: { id: member.subteam_id, name: member.subteam_name }, members: [] };
      groups.set(member.subteam_id, group);
    }
    group.members.push(member);
  }

  const rank: Record<ElevatedRole, number> = { pres: 0, admin: 1, exec: 2 };
  for (const group of groups.values()) {
    group.members.sort(
      (a, b) => rank[a.role] - rank[b.role] || a.full_name.localeCompare(b.full_name)
    );
  }

  return [...groups.values()].sort(
    (a, b) => (order.get(a.subteam.id) ?? 999) - (order.get(b.subteam.id) ?? 999)
  );
}
