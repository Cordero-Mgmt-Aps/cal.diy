import { ErrorWithCode } from "@calcom/lib/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCallerFactory } from "../../../trpc";
import { companyRouter } from "./_router";

const { serviceMock } = vi.hoisted(() => ({
  serviceMock: {
    getForAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    searchUsers: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
    setMemberVisibility: vi.fn(),
    getCompanySlugForMember: vi.fn(),
  },
}));

vi.mock("@calcom/features/company/di/CompanyService.container", () => ({
  getCompanyService: () => serviceMock,
}));

vi.mock("@calcom/features/auth/lib/userFromSessionUtils", () => ({
  getUserSession: vi.fn(async (ctx: { user: unknown }) => ({ user: ctx.user, session: {} })),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  setUser: vi.fn(),
}));

const createCaller = createCallerFactory(companyRouter);

const callerFor = (role: "ADMIN" | "USER") =>
  createCaller({
    user: { id: 1, role },
  } as unknown as Parameters<typeof createCaller>[0]);

const adminCalls: [string, (caller: ReturnType<typeof callerFor>) => Promise<unknown>][] = [
  ["get", (c) => c.get()],
  ["create", (c) => c.create({ name: "Acme", slug: "acme" })],
  ["update", (c) => c.update({ name: "Acme" })],
  ["searchUsers", (c) => c.searchUsers({ search: "an" })],
  ["addMember", (c) => c.addMember({ userId: 2 })],
  ["removeMember", (c) => c.removeMember({ userId: 2 })],
  ["setMemberVisibility", (c) => c.setMemberVisibility({ userId: 2, showOnCompanyPage: false })],
];

describe("companyRouter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("as a non-admin", () => {
    it.each(adminCalls)("%s is FORBIDDEN and does not reach the service", async (_name, call) => {
      await expect(call(callerFor("USER"))).rejects.toMatchObject({ code: "FORBIDDEN" });

      for (const method of Object.values(serviceMock)) {
        expect(method).not.toHaveBeenCalled();
      }
    });

    it("myCompany returns the slug of the user's company", async () => {
      serviceMock.getCompanySlugForMember.mockResolvedValue({ slug: "acme" });

      const result = await callerFor("USER").myCompany();

      expect(result).toEqual({ slug: "acme" });
      expect(serviceMock.getCompanySlugForMember).toHaveBeenCalledWith(1);
    });
  });

  describe("as an admin", () => {
    it("create reaches the service with the normalized slug", async () => {
      serviceMock.create.mockResolvedValue({ id: 1 });

      await callerFor("ADMIN").create({ name: "Acme", slug: "My Co" });

      expect(serviceMock.create).toHaveBeenCalledWith({ name: "Acme", slug: "my-co" });
    });

    it("surfaces a service BadRequest as BAD_REQUEST with the i18n key", async () => {
      serviceMock.create.mockRejectedValue(ErrorWithCode.Factory.BadRequest("company_already_exists"));

      await expect(callerFor("ADMIN").create({ name: "Acme", slug: "acme" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "company_already_exists",
      });
    });

    it("surfaces a service NotFound as NOT_FOUND", async () => {
      serviceMock.addMember.mockRejectedValue(ErrorWithCode.Factory.NotFound("company_not_found"));

      await expect(callerFor("ADMIN").addMember({ userId: 2 })).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "company_not_found",
      });
    });

    it("rejects an invalid slug before reaching the service", async () => {
      await expect(callerFor("ADMIN").create({ name: "Acme", slug: "a_b" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(serviceMock.create).not.toHaveBeenCalled();
    });

    it("rejects a non-positive user id", async () => {
      await expect(callerFor("ADMIN").addMember({ userId: 0 })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    });

    it("setMemberVisibility passes the flag to the service", async () => {
      await callerFor("ADMIN").setMemberVisibility({ userId: 2, showOnCompanyPage: false });

      expect(serviceMock.setMemberVisibility).toHaveBeenCalledWith(2, false);
    });

    it("searchUsers trims the search term", async () => {
      serviceMock.searchUsers.mockResolvedValue([]);

      await callerFor("ADMIN").searchUsers({ search: "  an  " });

      expect(serviceMock.searchUsers).toHaveBeenCalledWith("an");
    });
  });
});
