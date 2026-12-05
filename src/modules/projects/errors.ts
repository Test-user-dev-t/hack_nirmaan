/** A user-correctable problem, optionally tied to one form field. */
export class ProjectInputError extends Error {
  constructor(
    message: string,
    public readonly field?: string
  ) {
    super(message);
    this.name = "ProjectInputError";
  }
}
