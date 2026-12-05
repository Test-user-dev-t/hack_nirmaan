import { describe, expect, it } from "vitest";
import {
  AuthorizationError,
  assertHasRole,
  assertProjectAccess,
  hasRole,
  isProjectMember,
  type AuthenticatedUser,
  type ProjectMembership,
} from "@/lib/permissions";

const adminUser: AuthenticatedUser = {
  id: "u-admin",
  email: "admin@nirman.org",
  name: "Admin",
  role: "admin",
};

const partnershipUser: AuthenticatedUser = {
  id: "u-part",
  email: "partnership@nirman.org",
  name: "Partnership",
  role: "partnership",
};

const opsUser: AuthenticatedUser = {
  id: "u-ops",
  email: "ops@nirman.org",
  name: "Ops",
  role: "ops",
};

const memberships: ProjectMembership[] = [
  { userId: "u-ops", projectId: "proj-1" },
  { userId: "u-part", projectId: "proj-1" },
];

describe("server permission checks", () => {
  it("checks roles accurately", () => {
    expect(hasRole(null, ["admin"])).toBe(false);
    expect(hasRole(opsUser, ["ops", "admin"])).toBe(true);
    expect(hasRole(opsUser, ["partnership"])).toBe(false);

    expect(() => assertHasRole(null, ["ops"])).toThrowError(AuthorizationError);
    expect(() => assertHasRole(opsUser, ["partnership"])).toThrowError(
      AuthorizationError
    );
    expect(() => assertHasRole(partnershipUser, ["partnership"])).not.toThrow();
  });

  it("rejects a user outside the project", () => {
    expect(isProjectMember("u-ops", "proj-1", [])).toBe(false);
    expect(isProjectMember("u-ops", "proj-1", memberships)).toBe(true);
    expect(isProjectMember("u-ops", "proj-2", memberships)).toBe(false);

    expect(() =>
      assertProjectAccess(opsUser, "proj-1", ["ops", "partnership"], [])
    ).toThrowError("You do not have access to this project.");

    expect(() =>
      assertProjectAccess(opsUser, "proj-2", ["ops", "partnership"], memberships)
    ).toThrowError("You do not have access to this project.");

    expect(() =>
      assertProjectAccess(
        partnershipUser,
        "proj-2",
        ["ops", "partnership"],
        memberships
      )
    ).toThrowError("You do not have access to this project.");
  });

  it("allows an assigned project member or admin with the required role", () => {
    expect(
      assertProjectAccess(opsUser, "proj-1", ["ops"], memberships)
    ).toEqual(opsUser);

    expect(
      assertProjectAccess(adminUser, "proj-2", ["admin", "ops"], memberships)
    ).toEqual(adminUser);
  });
});
