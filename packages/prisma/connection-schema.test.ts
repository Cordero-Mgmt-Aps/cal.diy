import { describe, expect, it } from "vitest";
import { getSchemaFromConnectionString, getSearchPathOptions } from "./connection-schema";

const base = "postgresql://user:pass@localhost:5432/calendso";

describe("connection-schema", () => {
  it("returns undefined when there is no schema param", () => {
    expect(getSchemaFromConnectionString(base)).toBeUndefined();
    expect(getSearchPathOptions(base)).toBeUndefined();
  });

  it("reads the schema param and builds search_path options", () => {
    expect(getSchemaFromConnectionString(`${base}?schema=calcom`)).toBe("calcom");
    expect(getSearchPathOptions(`${base}?schema=calcom`)).toBe("-c search_path=calcom");
  });

  it("keeps the schema but omits options behind pgbouncer", () => {
    const url = `${base}?pgbouncer=true&schema=calcom`;
    expect(getSchemaFromConnectionString(url)).toBe("calcom");
    expect(getSearchPathOptions(url)).toBeUndefined();
  });

  it("treats an empty schema param as unset", () => {
    expect(getSchemaFromConnectionString(`${base}?schema=`)).toBeUndefined();
    expect(getSearchPathOptions(`${base}?schema=`)).toBeUndefined();
  });

  it("rejects schema values that are not plain identifiers", () => {
    for (const schema of ["calcom%20-c%20foo=bar", "a;b"]) {
      const url = `${base}?schema=${schema}`;
      expect(getSchemaFromConnectionString(url)).toBeUndefined();
      expect(getSearchPathOptions(url)).toBeUndefined();
    }
  });

  it("returns undefined for empty and garbage input", () => {
    for (const input of [undefined, "", "not a url", "://??"]) {
      expect(getSchemaFromConnectionString(input)).toBeUndefined();
      expect(getSearchPathOptions(input)).toBeUndefined();
    }
  });
});
