// Reads from the WorkOS Sync Engine mirror in the `workos` schema.
// Until the Sync Engine creates that schema, Postgres returns 42P01
// (undefined table) and each helper returns its fallback.
import { sql } from "./db";
import { workos } from "./workos";

async function fromMirror<T>(query: Promise<T>, fallback: T): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if ((error as { code?: string }).code === "42P01") return fallback;
    throw error;
  }
}

// Finds the WorkOS organization that has verified this email domain.
export async function findOrganizationByDomain(domain: string) {
  const rows = await fromMirror(
    sql`
      SELECT organization_id FROM workos.organization_domains_live
       WHERE domain = ${domain} AND state = 'verified'
       LIMIT 1`,
    [],
  );
  if (rows[0]) return rows[0].organization_id as string;

  // No mirror yet, or the domain isn't mirrored: ask the WorkOS API.
  const { data } = await workos.organizations.listOrganizations({
    domains: [domain],
  });
  return data[0]?.id ?? null;
}

// True when the organization's directory lists this person but no longer as active.
export async function isDeprovisioned(organizationId: string, email: string) {
  const rows = await fromMirror(
    sql`
      SELECT EXISTS (
               SELECT 1 FROM workos.directory_users
                WHERE organization_id = ${organizationId} AND lower(email) = ${email}
             )
         AND NOT EXISTS (
               SELECT 1 FROM workos.directory_users_live
                WHERE organization_id = ${organizationId} AND lower(email) = ${email}
                  AND state = 'active'
             ) AS deprovisioned`,
    [{ deprovisioned: false }],
  );
  return rows[0].deprovisioned === true;
}

export async function getConnections(organizationId: string) {
  return fromMirror(
    sql`
      SELECT id, name, connection_type, state FROM workos.connections_live
       WHERE organization_id = ${organizationId}
       ORDER BY name`,
    null,
  );
}

export async function getDirectoryUsers(organizationId: string) {
  return fromMirror(
    sql`
      SELECT email, first_name, last_name, state FROM workos.directory_users_live
       WHERE organization_id = ${organizationId}
       ORDER BY email`,
    null,
  );
}
