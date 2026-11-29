import type { ExecTeamRole } from "@uwdsc/common/types";

/**
 * A change with its role and subteam already worked out by the service. `alum` rows
 * carry no subteam or position.
 */
export interface ResolvedExecTeamChange {
  profile_id: string;
  role: ExecTeamRole;
  subteam_id: number | null;
  position_id: number | null;
}
