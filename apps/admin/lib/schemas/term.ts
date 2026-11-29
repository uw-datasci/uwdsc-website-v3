import { z } from "zod";

/** Payload for creating a term. Codes look like `W26` / `S26` / `F26`. */
export const createTermSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[WSF]\d{2}$/, { error: "Use a season letter and 2-digit year, e.g. W27" }),
    start_date: z.iso.datetime({ error: "Invalid start date" }),
    end_date: z.iso.datetime({ error: "Invalid end date" }),
  })
  .refine((data) => new Date(data.end_date) > new Date(data.start_date), {
    message: "End date must be after the start date",
    path: ["end_date"],
  });

export type CreateTermFormValues = z.input<typeof createTermSchema>;
