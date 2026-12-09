import type { Prisma } from "@prisma/client";
import { ProjectInputError } from "@/modules/projects/errors";

type Reader = Pick<Prisma.TransactionClient, "projectFunding">;

/**
 * Spending is not tied to one grant, so a category is refused only when every grant funding the
 * project limits its use to categories that leave this one out. A project with any unrestricted
 * grant, or with no funding yet, may spend on anything.
 */
export async function assertSpendAllowed(db: Reader, projectId: string, category: string, field = "category"): Promise<void> {
  const funding = await db.projectFunding.findMany({
    where: { projectId },
    select: { grant: { select: { title: true, allowedCategories: true } } },
  });
  if (funding.length === 0) return;
  const wanted = category.trim().toLowerCase();
  const allows = funding.some(
    ({ grant }) => grant.allowedCategories.length === 0 || grant.allowedCategories.some((c) => c.trim().toLowerCase() === wanted)
  );
  if (!allows) {
    throw new ProjectInputError(`The funding for this project cannot be spent on "${category}". Choose a category the grant allows.`, field);
  }
}
