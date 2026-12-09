import { z } from "zod";

export const ROLES = ["admin", "partnership", "ops", "field"] as const;
export type Role = (typeof ROLES)[number];

export const roleSchema = z.enum(ROLES);

export const signInSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export type SignInInput = z.infer<typeof signInSchema>;

/** Parse an untrusted role string, falling back to null when invalid. */
export function parseRole(value: unknown): Role | null {
  const result = roleSchema.safeParse(value);
  return result.success ? result.data : null;
}
