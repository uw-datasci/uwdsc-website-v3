import { ApiError, type CreateTermInput, type Term } from "@uwdsc/common/types";
import { TermRepository } from "./term.repository";

class TermService {
  private readonly repository = new TermRepository();

  /**
   * Create a term. The active term follows the dates (`public.active_term_id()`), so a new
   * term needs no activation; once it exists, a hiring cycle can target it. Throws 409 for
   * a duplicate code or a window that overlaps an existing term.
   */
  async createTerm(input: CreateTermInput): Promise<Term> {
    try {
      if (await this.repository.findTermByCode(input.code)) {
        throw new ApiError(`Term ${input.code} already exists`, 409);
      }
      const overlapping = await this.repository.findOverlappingTerm(
        input.start_date,
        input.end_date
      );
      if (overlapping) {
        throw new ApiError(`Dates overlap the existing term ${overlapping.code}`, 409);
      }
      return await this.repository.createTerm(input);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const code = (error as { code?: string }).code;
      if (code === "23505" || code === "23P01") {
        throw new ApiError("Term code or dates conflict with an existing term", 409);
      }
      throw new ApiError(`Failed to create term: ${(error as Error).message}`, 500);
    }
  }
}

export const termService = new TermService();
