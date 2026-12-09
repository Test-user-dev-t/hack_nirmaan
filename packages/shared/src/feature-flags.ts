import { z } from "zod";

export const featureFlagsSchema = z.object({
  FEATURE_DONOR_PORTAL: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  FEATURE_FIELD_APP: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
});

export type FeatureFlags = z.output<typeof featureFlagsSchema>;

/** Pass the app's environment from server code so this package is also safe to import in browsers. */
export function readFeatureFlags(env: Readonly<Record<string, string | undefined>>): FeatureFlags {
  return featureFlagsSchema.parse(env);
}
