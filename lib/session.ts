import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";
import { isDeprovisioned } from "./mirror";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newSessionToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export type Session = {
  userId: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  organizationId: string;
  organizationName: string;
};

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [row] = await sql`
    SELECT u.id, u.email, u.first_name, u.last_name,
           o.id AS organization_id, o.name AS organization_name
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN organizations o ON o.id = u.organization_id
     WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now()`;
  if (!row) return null;

  // End every session of a user the organization's directory has deactivated.
  if (await isDeprovisioned(row.organization_id, row.email)) {
    await sql`DELETE FROM sessions WHERE user_id = ${row.id}`;
    return null;
  }

  return {
    userId: Number(row.id),
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
  };
}
