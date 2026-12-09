import { z } from "zod";
import { parseDateOnly } from "./dates";
import { FUND_ORIGINS, PARTNER_KINDS } from "./enums";
import { dateField, decimalField, optionalText, requiredText } from "./projects";

const positiveAmount = (label: string) =>
  decimalField(label, 12, 2).refine((value) => Number(value) > 0, `${label} must be more than 0.`);

export const partnerSchema = z.object({
  kind: z.enum(PARTNER_KINDS, "Choose what kind of funder this is.").default("CORPORATE"),
  name: requiredText("Partner name", 200),
  contactName: optionalText(200),
  contactEmail: z
    .union([z.literal(""), z.email("Enter a valid email address.").max(254)])
    .optional()
    .transform((value) => value || null),
});

const optionalDate = (label: string) =>
  z.preprocess(
    (value) => (value === "" ? null : value),
    z.iso.date(`${label} must be a valid date.`).transform(parseDateOnly).nullish()
  );

export const grantSchema = z
  .object({
    title: requiredText("Grant title", 200),
    agreementRef: optionalText(100),
    totalAmount: positiveAmount("Grant amount"),
    fundOrigin: z.enum(FUND_ORIGINS, "Choose where the money comes from.").default("DOMESTIC"),
    restriction: optionalText(200),
    onBehalfOf: optionalText(200),
    unitCost: z.preprocess(
      (value) => (value === "" ? null : value),
      positiveAmount("Cost per unit").nullish()
    ).transform((value) => value ?? null),
    unitLabel: optionalText(60),
    allowedCategories: z
      .array(z.string().trim().min(1).max(60))
      .max(30, "Choose at most 30 categories.")
      .default([])
      .transform((list) => [...new Set(list)]),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a three-letter currency code, such as INR.")
      .default("INR"),
    startDate: dateField("Start date"),
    endDate: optionalDate("End date").transform((value) => value ?? null),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "End date must be on or after the start date.",
  })
  .refine((data) => !data.unitCost || data.unitLabel, {
    path: ["unitLabel"],
    message: "Say what one unit is, such as child or lab.",
  });

export const fundingSchema = z.object({
  amount: positiveAmount("Allocated amount"),
});
