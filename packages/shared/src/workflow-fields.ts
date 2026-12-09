import { z } from "zod";
import { decimalField, requiredText } from "./projects";

export const inrAmountSchema = decimalField("Amount in INR", 12, 2);
export const targetQuantitySchema = decimalField("Target", 14, 4);

export const blobKeySchema = requiredText("Attachment", 1024).refine(
  (key) => !/[\\?#:\s]/.test(key) && key.split("/").every((part) => part && part !== "." && part !== ".."),
  "Use a private Blob key."
);

export const workflowTimestampSchema = z.iso.datetime({ offset: true });
