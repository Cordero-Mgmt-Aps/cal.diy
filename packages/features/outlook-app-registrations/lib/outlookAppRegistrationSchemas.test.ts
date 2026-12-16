import { describe, expect, it } from "vitest";
import {
  createOutlookAppRegistrationInputSchema,
  outlookTenantSchema,
  updateOutlookAppRegistrationInputSchema,
} from "./outlookAppRegistrationSchemas";

const GUID = "11111111-2222-3333-4444-555555555555";
const valid = { displayName: "  Contoso  ", clientId: GUID, clientSecret: "s3cret", tenant: "common" };

describe("createOutlookAppRegistrationInputSchema", () => {
  it("trims the display name", () => {
    expect(createOutlookAppRegistrationInputSchema.parse(valid).displayName).toBe("Contoso");
  });

  it("requires a display name", () => {
    const result = createOutlookAppRegistrationInputSchema.safeParse({ ...valid, displayName: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("outlook_registration_name_required");
  });

  it("rejects a client id that is not a GUID", () => {
    const result = createOutlookAppRegistrationInputSchema.safeParse({ ...valid, clientId: "abc" });
    expect(result.error?.issues[0].message).toBe("outlook_registration_client_id_invalid");
  });

  it("requires a secret on create", () => {
    const result = createOutlookAppRegistrationInputSchema.safeParse({ ...valid, clientSecret: "" });
    expect(result.error?.issues[0].message).toBe("outlook_registration_client_secret_required");
  });
});

describe("outlookTenantSchema", () => {
  it("accepts common, a GUID and a domain", () => {
    expect(outlookTenantSchema.parse("common")).toBe("common");
    expect(outlookTenantSchema.parse(GUID.toUpperCase())).toBe(GUID);
    expect(outlookTenantSchema.parse(" Contoso.COM ")).toBe("contoso.com");
  });

  it.each(["organizations", "consumers", "", "contoso", "-bad.com"])("refuses %j", (value) => {
    const result = outlookTenantSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("outlook_registration_tenant_invalid");
  });
});

describe("updateOutlookAppRegistrationInputSchema", () => {
  it("allows an empty or missing secret", () => {
    expect(updateOutlookAppRegistrationInputSchema.safeParse({ id: "a", displayName: "X" }).success).toBe(
      true
    );
    expect(
      updateOutlookAppRegistrationInputSchema.safeParse({ id: "a", displayName: "X", clientSecret: "" })
        .success
    ).toBe(true);
  });

  it("drops client id and tenant", () => {
    const parsed = updateOutlookAppRegistrationInputSchema.parse({
      id: "a",
      displayName: "X",
      clientId: GUID,
      tenant: "common",
    });
    expect(parsed).not.toHaveProperty("clientId");
    expect(parsed).not.toHaveProperty("tenant");
  });
});
