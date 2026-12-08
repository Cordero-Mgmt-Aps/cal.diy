const parseConnectionUrl = (url?: string): URL | undefined => {
  if (!url) return undefined;
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
};

// The value is interpolated into a libpq startup option (`-c search_path=<schema>`),
// so anything beyond a plain identifier could inject extra server settings.
const SCHEMA_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export const getSchemaFromConnectionString = (url?: string): string | undefined => {
  const schema = parseConnectionUrl(url)?.searchParams.get("schema");
  if (!schema || !SCHEMA_IDENTIFIER.test(schema)) return undefined;
  return schema;
};

// Poolers (pgbouncer) reject or drop startup options, so in that mode the schema
// must come from a role-level search_path setting instead.
export const getSearchPathOptions = (url?: string): string | undefined => {
  const parsed = parseConnectionUrl(url);
  if (!parsed) return undefined;
  const schema = getSchemaFromConnectionString(url);
  if (!schema) return undefined;
  if (parsed.searchParams.get("pgbouncer") === "true") return undefined;
  return `-c search_path=${schema}`;
};
