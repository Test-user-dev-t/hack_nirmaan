import type { PeopleOptions } from "@nirman/shared";
import { describe, expect, it } from "vitest";
import { filterAccounts, listAccounts } from "../accounts-data";

const disabledAt = "2026-12-09T09:00:00.000Z";
const contact = { id: "donor", name: "Anjali Shah", email: "anjali@example.org", role: "donor" } as const;
const options: PeopleOptions = {
  sites: [],
  partners: [],
  people: [
    { ...contact, scope: "Sahyog Foundation", contactId: "contact-1" },
    { ...contact, scope: "Community Trust", contactId: "contact-2" },
    { id: "field", name: "Arun Rao", email: "arun@example.org", role: "field", scope: "Pune", disabledAt },
  ],
  staff: [
    {
      id: "admin",
      name: "Admin",
      email: "admin@example.org",
      role: "admin",
      disabledAt: null,
      disabledReason: null,
      projectCount: 0,
      createdAt: disabledAt,
    },
  ],
};

describe("admin account list", () => {
  const accounts = listAccounts(options);

  it("lists a multi-partner contact once and accepts older responses without a disabled date", () => {
    expect(accounts.map(({ id }) => id)).toEqual(["admin", "donor", "field"]);
    expect(accounts.find(({ id }) => id === "donor")?.disabledAt).toBeNull();
  });

  it("hides disabled accounts from the active list and lets an admin find them in the inactive list", () => {
    expect(filterAccounts(accounts, "", "", "active").map(({ id }) => id)).toEqual(["admin", "donor"]);
    expect(filterAccounts(accounts, "", "field", "inactive").map(({ id }) => id)).toEqual(["field"]);
    expect(filterAccounts(accounts, "", "field", "")).toHaveLength(1);
  });

  it("combines role and status with case-insensitive name or email search", () => {
    expect(filterAccounts(accounts, "  ANJALI@EXAMPLE ", "donor", "active").map(({ id }) => id)).toEqual(["donor"]);
    expect(filterAccounts(accounts, "arun rao", "field", "inactive").map(({ id }) => id)).toEqual(["field"]);
    expect(filterAccounts(accounts, "anjali", "field", "active")).toEqual([]);
  });
});
