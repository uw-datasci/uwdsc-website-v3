import type { UserRole } from "../shared/enums";
import type { SubteamOption } from "./team";

export type ExecTeamRole = Extract<UserRole, "exec" | "admin" | "pres" | "alum">;

export type ElevatedRole = Exclude<ExecTeamRole, "alum">;

/** A current exec, VP, or president, as shown on the Exec Team page. */
export interface ExecTeamMember {
  profile_id: string;
  full_name: string;
  email: string | null;
  role: ElevatedRole;
  subteam_id: number;
  subteam_name: string;
  position_id: number | null;
  position_name: string | null;
  has_paid: boolean;
}

/** An `org.exec_positions` row with the fields needed to suggest a subteam and role. */
export interface ExecPositionOption {
  id: number;
  name: string;
  is_vp: boolean;
  subteam_id: number | null;
}

/** A former exec (`alum` role). */
export interface ExecAlum {
  profile_id: string;
  full_name: string;
  email: string | null;
}

/** Everything the Exec Team page needs in one request. */
export interface ExecTeamRoster {
  team: ExecTeamMember[];
  positions: ExecPositionOption[];
  subteams: SubteamOption[];
}

/**
 * Put someone on the team in a position. Their access level is derived from the position
 * on the server, and the subteam comes from the position unless it has none.
 */
export interface ExecTeamAssignment {
  profile_id: string;
  position_id: number;
  subteam_id: number | null;
}

/** One all-or-nothing save from the Exec Team page. */
export interface ExecTeamChanges {
  assign: ExecTeamAssignment[];
  retire: string[];
}
