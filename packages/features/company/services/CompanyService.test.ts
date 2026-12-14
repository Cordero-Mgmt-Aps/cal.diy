import type { CompanyRepository } from "@calcom/features/company/repositories/CompanyRepository";
import type { CompanyDto } from "@calcom/lib/dto/CompanyDto";
import { ErrorWithCode } from "@calcom/lib/errors";
import { uploadLogo } from "@calcom/lib/server/avatar";
import { resizeBase64Image } from "@calcom/lib/server/resizeBase64Image";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_LOGO_DATA_URL_LENGTH } from "../lib/companySchemas";
import { CompanyService } from "./CompanyService";

vi.mock("@calcom/lib/server/avatar", () => ({ uploadLogo: vi.fn() }));
vi.mock("@calcom/lib/server/resizeBase64Image", () => ({ resizeBase64Image: vi.fn() }));

const company: CompanyDto = {
  id: 1,
  name: "Acme",
  slug: "acme",
  logoUrl: null,
  brandColor: null,
  darkBrandColor: null,
};

const createRepositoryMock = () => ({
  findFirst: vi.fn(),
  findFirstIncludeMembers: vi.fn(),
  findBySlugIncludeMembers: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  addMember: vi.fn(),
  findUserLocked: vi.fn(),
  removeMember: vi.fn(),
  updateMemberVisibility: vi.fn(),
  findUsersNotInTeam: vi.fn(),
  findSlugByMemberUserId: vi.fn(),
  findUserRole: vi.fn(),
});

const publicMember = (
  overrides: Partial<{
    showOnCompanyPage: boolean;
    name: string | null;
    username: string | null;
    avatarUrl: string | null;
    locked: boolean;
  }> = {}
) => {
  const { showOnCompanyPage = true, ...user } = overrides;
  return {
    showOnCompanyPage,
    user: { name: "Ana", username: "ana", avatarUrl: null, locked: false, ...user },
  };
};

describe("CompanyService", () => {
  let repository: ReturnType<typeof createRepositoryMock>;
  let service: CompanyService;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = createRepositoryMock();
    service = new CompanyService({ companyRepository: repository as unknown as CompanyRepository });
  });

  describe("create", () => {
    it("creates the company when none exists", async () => {
      repository.findFirst.mockResolvedValue(null);
      repository.create.mockResolvedValue(company);

      const result = await service.create({ name: "Acme", slug: "acme" });

      expect(repository.create).toHaveBeenCalledWith({ name: "Acme", slug: "acme" });
      expect(result).toEqual(company);
    });

    it("refuses a second company without calling create", async () => {
      repository.findFirst.mockResolvedValue(company);

      const promise = service.create({ name: "Other", slug: "other" });

      await expect(promise).rejects.toBeInstanceOf(ErrorWithCode);
      await expect(promise).rejects.toMatchObject({ message: "company_already_exists" });
      expect(repository.create).not.toHaveBeenCalled();
    });
  });

  describe("update", () => {
    it("throws NotFound when there is no company", async () => {
      repository.findFirst.mockResolvedValue(null);

      await expect(service.update({ name: "X" })).rejects.toMatchObject({ message: "company_not_found" });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it("leaves the logo untouched when logo is undefined", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.update.mockResolvedValue(company);

      await service.update({ name: "New", brandColor: "#abc", darkBrandColor: null });

      expect(repository.update).toHaveBeenCalledWith(1, {
        name: "New",
        brandColor: "#abc",
        darkBrandColor: null,
      });
      expect(uploadLogo).not.toHaveBeenCalled();
    });

    it("clears the logo when logo is null", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.update.mockResolvedValue(company);

      await service.update({ logo: null });

      expect(repository.update).toHaveBeenCalledWith(1, { logoUrl: null });
    });

    it.each([
      "data:image/png;base64,AAA",
      "data:image/jpeg;base64,AAA",
      "data:image/jpg;base64,AAA",
    ])("uploads the resized logo for %s", async (logo) => {
      repository.findFirst.mockResolvedValue(company);
      repository.update.mockResolvedValue(company);
      vi.mocked(resizeBase64Image).mockResolvedValue("resized");
      vi.mocked(uploadLogo).mockResolvedValue("/api/avatar/key.png");

      await service.update({ logo });

      expect(resizeBase64Image).toHaveBeenCalledWith(logo);
      expect(uploadLogo).toHaveBeenCalledWith({ teamId: 1, logo: "resized" });
      expect(repository.update).toHaveBeenCalledWith(1, { logoUrl: "/api/avatar/key.png" });
    });

    it("rejects an oversized logo before resizing", async () => {
      repository.findFirst.mockResolvedValue(company);
      const logo = `data:image/png;base64,${"A".repeat(MAX_LOGO_DATA_URL_LENGTH)}`;

      await expect(service.update({ logo })).rejects.toMatchObject({ message: "company_logo_invalid" });
      expect(resizeBase64Image).not.toHaveBeenCalled();
    });

    it.each([
      "https://example.com/logo.png",
      "data:image/svg+xml;base64,AAA",
      "nonsense",
    ])("rejects the logo %s", async (logo) => {
      repository.findFirst.mockResolvedValue(company);

      await expect(service.update({ logo })).rejects.toMatchObject({ message: "company_logo_invalid" });
      expect(uploadLogo).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe("getForAdmin", () => {
    it("returns null when there is no company", async () => {
      repository.findFirstIncludeMembers.mockResolvedValue(null);
      expect(await service.getForAdmin()).toBeNull();
    });

    it("keeps hidden and locked members and sorts them by display name", async () => {
      const member = (userId: number, name: string | null, username: string | null) => ({
        userId,
        name,
        username,
        email: `${userId}@example.com`,
        avatarUrl: null,
        locked: userId === 2,
        showOnCompanyPage: userId !== 3,
      });
      repository.findFirstIncludeMembers.mockResolvedValue({
        ...company,
        members: [
          member(1, "Zoe", "zoe"),
          member(2, "bruno", "b"),
          member(3, "", "carla"),
          member(4, null, null),
        ],
      });

      const result = await service.getForAdmin();

      expect(result?.members.map((m) => m.userId)).toEqual([4, 2, 3, 1]);
    });
  });

  describe("searchUsers", () => {
    it("returns an empty list when there is no company", async () => {
      repository.findFirst.mockResolvedValue(null);

      expect(await service.searchUsers("an")).toEqual([]);
      expect(repository.findUsersNotInTeam).not.toHaveBeenCalled();
    });

    it("searches users outside the company with a limit of 10", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.findUsersNotInTeam.mockResolvedValue([]);

      await service.searchUsers("an");

      expect(repository.findUsersNotInTeam).toHaveBeenCalledWith({ teamId: 1, search: "an", take: 10 });
    });
  });

  describe("members", () => {
    it("addMember adds to the company", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.findUserLocked.mockResolvedValue(false);

      await service.addMember(7);

      expect(repository.addMember).toHaveBeenCalledWith({ teamId: 1, userId: 7 });
    });

    it.each([true, null])("addMember rejects a locked or missing user (%s)", async (locked) => {
      repository.findFirst.mockResolvedValue(company);
      repository.findUserLocked.mockResolvedValue(locked);

      await expect(service.addMember(7)).rejects.toMatchObject({ message: "company_member_not_found" });
      expect(repository.addMember).not.toHaveBeenCalled();
    });

    it("addMember throws NotFound without a company", async () => {
      repository.findFirst.mockResolvedValue(null);

      await expect(service.addMember(7)).rejects.toMatchObject({ message: "company_not_found" });
      expect(repository.addMember).not.toHaveBeenCalled();
    });

    it("removeMember removes from the company", async () => {
      repository.findFirst.mockResolvedValue(company);

      await service.removeMember(7);

      expect(repository.removeMember).toHaveBeenCalledWith({ teamId: 1, userId: 7 });
    });

    it("removeMember throws NotFound without a company", async () => {
      repository.findFirst.mockResolvedValue(null);

      await expect(service.removeMember(7)).rejects.toMatchObject({ message: "company_not_found" });
    });

    it("setMemberVisibility updates the membership", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.updateMemberVisibility.mockResolvedValue(1);

      await service.setMemberVisibility(7, false);

      expect(repository.updateMemberVisibility).toHaveBeenCalledWith({
        teamId: 1,
        userId: 7,
        showOnCompanyPage: false,
      });
    });

    it("setMemberVisibility throws when the user is not a member", async () => {
      repository.findFirst.mockResolvedValue(company);
      repository.updateMemberVisibility.mockResolvedValue(0);

      await expect(service.setMemberVisibility(7, true)).rejects.toMatchObject({
        message: "company_member_not_found",
      });
    });

    it("setMemberVisibility throws NotFound without a company", async () => {
      repository.findFirst.mockResolvedValue(null);

      await expect(service.setMemberVisibility(7, true)).rejects.toMatchObject({
        message: "company_not_found",
      });
    });
  });

  describe("getPublicPage", () => {
    const baseRow = {
      name: "Acme",
      slug: "acme",
      logoUrl: null,
      brandColor: "#112233",
      darkBrandColor: null,
    };

    it("returns null for an unknown slug", async () => {
      repository.findBySlugIncludeMembers.mockResolvedValue(null);
      expect(await service.getPublicPage("nope")).toBeNull();
    });

    it("drops hidden, locked and username-less members", async () => {
      repository.findBySlugIncludeMembers.mockResolvedValue({
        ...baseRow,
        members: [
          publicMember({ username: "visible" }),
          publicMember({ username: "hidden", showOnCompanyPage: false }),
          publicMember({ username: "locked", locked: true }),
          publicMember({ username: null }),
          publicMember({ username: "" }),
        ],
      });

      const result = await service.getPublicPage("acme");

      expect(result?.members.map((m) => m.username)).toEqual(["visible"]);
    });

    it("sorts by name and falls back to the username when the name is empty", async () => {
      repository.findBySlugIncludeMembers.mockResolvedValue({
        ...baseRow,
        members: [
          publicMember({ name: "Zoe", username: "zoe" }),
          publicMember({ name: "", username: "bruno" }),
          publicMember({ name: "  ", username: "alice" }),
          publicMember({ name: "carla", username: "c" }),
        ],
      });

      const result = await service.getPublicPage("acme");

      expect(result?.members.map((m) => m.username)).toEqual(["alice", "bruno", "c", "zoe"]);
    });

    it("exposes only name, username and avatar for members", async () => {
      repository.findBySlugIncludeMembers.mockResolvedValue({
        ...baseRow,
        members: [publicMember({ avatarUrl: "/a.png" })],
      });

      const result = await service.getPublicPage("acme");

      expect(result?.members[0]).toEqual({ name: "Ana", username: "ana", avatarUrl: "/a.png" });
      expect(result?.members[0]).not.toHaveProperty("email");
      expect(result?.members[0]).not.toHaveProperty("userId");
      expect(result).not.toHaveProperty("id");
    });

    it("returns an empty member list when nobody is listed", async () => {
      repository.findBySlugIncludeMembers.mockResolvedValue({
        ...baseRow,
        members: [publicMember({ showOnCompanyPage: false })],
      });

      const result = await service.getPublicPage("acme");

      expect(result).toEqual({ ...baseRow, members: [] });
    });
  });

  describe("getCompanySlugForMember", () => {
    it("returns the slug for a member", async () => {
      repository.findSlugByMemberUserId.mockResolvedValue("acme");
      expect(await service.getCompanySlugForMember(7)).toEqual({ slug: "acme" });
    });

    it("returns null for a non-member", async () => {
      repository.findSlugByMemberUserId.mockResolvedValue(null);
      expect(await service.getCompanySlugForMember(7)).toBeNull();
    });
  });

  describe("isInstanceAdmin", () => {
    it("is true only for the ADMIN role", async () => {
      repository.findUserRole.mockResolvedValueOnce("ADMIN");
      expect(await service.isInstanceAdmin(1)).toBe(true);

      repository.findUserRole.mockResolvedValueOnce("USER");
      expect(await service.isInstanceAdmin(2)).toBe(false);

      repository.findUserRole.mockResolvedValueOnce(null);
      expect(await service.isInstanceAdmin(3)).toBe(false);
    });
  });
});
