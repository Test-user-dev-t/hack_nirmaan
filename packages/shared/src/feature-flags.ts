import { z } from "zod";

const flagSchema = z.enum(["true", "false"]).transform((value) => value === "true");
export const featureFlagsSchema = z.object({
  FEATURE_DONOR_PORTAL: flagSchema.prefault("false"),
  FEATURE_FIELD_APP: flagSchema.prefault("true"),
});

export type FeatureFlags = z.output<typeof featureFlagsSchema>;

/** Pass the app's server environment, or an explicit subset at the client boundary. */
export function readFeatureFlags(env: Readonly<Record<string, string | undefined>>): FeatureFlags {
  return featureFlagsSchema.parse(env);
}
