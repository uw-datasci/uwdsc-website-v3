import { z } from "zod";

/**
 * Exec Team page saves: assign people to positions and retire people. There is no
 * role field: the server derives each person's access level from their position.
 */
export const execTeamChangesSchema = z
  .object({
    assign: z
      .array(
        z.object({
          profile_id: z.uuid(),
          position_id: z.number().int(),
          subteam_id: z.number().int().nullable(),
        })
      )
      .max(200),
    retire: z.array(z.uuid()).max(200),
  })
  .refine((data) => data.assign.length + data.retire.length > 0, {
    message: "Nothing to save",
  });
