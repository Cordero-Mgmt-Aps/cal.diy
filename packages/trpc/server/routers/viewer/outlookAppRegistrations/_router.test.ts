import { ErrorWithCode } from "@calcom/lib/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCallerFactory } from "../../../trpc";
import { outlookAppRegistrationsRouter } from "./_router";

const { serviceMock } = vi.hoisted(() => ({
  serviceMock: {
    listForAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@calcom/features/outlook-app-registrations/di/OutlookAppRegistrationService.container", () => ({
  getOutlookAppRegistrationService: () => serviceMock,
}));

vi.mock("@calcom/features/auth/lib/userFromSessionUtils", () => ({
  getUserSession: vi.fn(async (ctx: { user: unknown }) => ({ user: ctx.user, session: {} })),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
  setUser: vi.fn(),
}));

const createCaller = createCallerFactory(outlookAppRegistrationsRouter);

const callerFor = (role: "ADMIN" | "USER") =>
  createCaller({
    user: { id: 1, role },
  } as unknown as Parameters<typeof createCaller>[0]);

const signedOutCaller = () => createCaller({ user: null } as unknown as Parameters<typeof createCaller>[0]);

const CLIENT_ID = "11111111-2222-3333-4444-555555555555";

const validCreate = {
  displayName: "Sales",
  clientId: CLIENT_ID,
  clientSecret: "super-secret-value",
  tenant: "common",
};

const dto = {
  id: "r1",
  displayName: "Sales",
  clientId: CLIENT_ID,
  tenant: "common",
  hasSecret: true,
  connectionCount: 2,
  isDefault: false,
};

type Caller = ReturnType<typeof callerFor>;

const calls: [string, (caller: Caller) => Promise<unknown>][] = [
  ["list", (c) => c.list()],
  ["create", (c) => c.create(validCreate)],
  ["update", (c) => c.update({ id: "r1", displayName: "Sales" })],
  ["delete", (c) => c.delete({ id: "r1" })],
];

const expectServiceUntouched = () => {
  for (const method of Object.values(serviceMock)) {
    expect(method).not.toHaveBeenCalled();
  }
};

describe("outlookAppRegistrationsRouter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("as a non-admin", () => {
    it.each(calls)("%s is FORBIDDEN and does not reach the service", async (_name, call) => {
      await expect(call(callerFor("USER"))).rejects.toMatchObject({ code: "FORBIDDEN" });
      expectServiceUntouched();
    });
  });

  describe("signed out", () => {
    it.each(calls)("%s is UNAUTHORIZED and does not reach the service", async (_name, call) => {
      await expect(call(signedOutCaller())).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expectServiceUntouched();
    });
  });

  describe("as an admin", () => {
    it("list returns the service result without any secret field", async () => {
      serviceMock.listForAdmin.mockResolvedValue([dto]);

      const result = await callerFor("ADMIN").list();

      expect(result).toEqual([dto]);
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain("clientSecret");
      expect(serialized).not.toContain("encryptedClientSecret");
    });

    it("create reaches the service with the parsed input and returns no secret", async () => {
      serviceMock.create.mockResolvedValue(dto);

      const result = await callerFor("ADMIN").create({
        ...validCreate,
        displayName: "  Sales  ",
        tenant: " Contoso.onmicrosoft.com ",
      });

      expect(serviceMock.create).toHaveBeenCalledWith({
        ...validCreate,
        tenant: "contoso.onmicrosoft.com",
      });
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain("clientSecret");
      expect(serialized).not.toContain("encryptedClientSecret");
    });

    it.each([
      ["a client id that is not a GUID", { clientId: "not-a-guid" }],
      ["an empty display name", { displayName: "  " }],
      ["an empty secret", { clientSecret: "" }],
      ["an invalid tenant", { tenant: "not a tenant" }],
    ])("create rejects %s before reaching the service", async (_label, override) => {
      await expect(callerFor("ADMIN").create({ ...validCreate, ...override })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expectServiceUntouched();
    });

    it("update reaches the service with the parsed input", async () => {
      serviceMock.update.mockResolvedValue({ id: "r1" });

      const result = await callerFor("ADMIN").update({ id: "r1", displayName: " Sales ", clientSecret: "" });

      expect(result).toEqual({ id: "r1" });
      expect(serviceMock.update).toHaveBeenCalledWith({ id: "r1", displayName: "Sales", clientSecret: "" });
    });

    it("update rejects an empty display name before reaching the service", async () => {
      await expect(callerFor("ADMIN").update({ id: "r1", displayName: "" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expectServiceUntouched();
    });

    it("delete passes the id to the service", async () => {
      serviceMock.delete.mockResolvedValue({ id: "r1" });

      expect(await callerFor("ADMIN").delete({ id: "r1" })).toEqual({ id: "r1" });
      expect(serviceMock.delete).toHaveBeenCalledWith("r1");
    });

    it("delete rejects an empty id", async () => {
      await expect(callerFor("ADMIN").delete({ id: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expectServiceUntouched();
    });

    it("delete surfaces outlook_registration_in_use as BAD_REQUEST", async () => {
      serviceMock.delete.mockRejectedValue(
        ErrorWithCode.Factory.BadRequest("outlook_registration_in_use", { connectionCount: 3 })
      );

      await expect(callerFor("ADMIN").delete({ id: "r1" })).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "outlook_registration_in_use",
      });
    });

    it("create surfaces outlook_registration_name_taken as BAD_REQUEST", async () => {
      serviceMock.create.mockRejectedValue(
        ErrorWithCode.Factory.BadRequest("outlook_registration_name_taken")
      );

      await expect(callerFor("ADMIN").create(validCreate)).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "outlook_registration_name_taken",
      });
    });

    it("update surfaces outlook_registration_not_found as NOT_FOUND", async () => {
      serviceMock.update.mockRejectedValue(ErrorWithCode.Factory.NotFound("outlook_registration_not_found"));

      await expect(callerFor("ADMIN").update({ id: "x", displayName: "A" })).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "outlook_registration_not_found",
      });
    });
  });
});
