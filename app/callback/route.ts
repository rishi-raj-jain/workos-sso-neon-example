import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { isDeprovisioned } from "@/lib/mirror";
import { newSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";
import { STATE_COOKIE } from "@/lib/sso";
import { clientId, workos } from "@/lib/workos";

function home(request: NextRequest, error?: string) {
  const url = new URL("/", request.url);
  if (error) url.searchParams.set("error", error);
  const response = NextResponse.redirect(url);
  response.cookies.delete(STATE_COOKIE);
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const pending = request.cookies.get(STATE_COOKIE)?.value;

  // The identity provider or WorkOS can send an error instead of a code.
  const error = params.get("error");
  if (error) return home(request, error);

  const code = params.get("code");
  if (!code) return home(request, "missing_code");

  // Every sign-in starts in this app, so `state` must match the cookie.
  const [savedState, expected] = pending?.split(":") ?? [];
  if (!savedState || params.get("state") !== savedState) {
    return home(request, "invalid_state");
  }

  let profile;
  try {
    ({ profile } = await workos.sso.getProfileAndToken({ code, clientId }));
  } catch {
    // The code is single use and expires after 5 minutes.
    return home(request, "invalid_code");
  }

  // The profile must come from the organization or connection sign-in started with.
  const organizationId = profile.organizationId;
  if (!organizationId) return home(request, "no_organization");
  if (expected !== organizationId && expected !== profile.connectionId) {
    return home(request, "wrong_organization");
  }

  const email = profile.email.toLowerCase();
  if (await isDeprovisioned(organizationId, email)) {
    return home(request, "deprovisioned");
  }

  const organization = await workos.organizations.getOrganization(organizationId);
  const { token, tokenHash } = newSessionToken();

  await sql.transaction([
    sql`
      INSERT INTO organizations (id, name)
      VALUES (${organization.id}, ${organization.name})
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
    sql`
      INSERT INTO users (organization_id, email, workos_profile_id, idp_id, first_name, last_name)
      VALUES (${organizationId}, ${email}, ${profile.id}, ${profile.idpId},
              ${profile.firstName ?? null}, ${profile.lastName ?? null})
      ON CONFLICT (organization_id, email) DO UPDATE
        SET workos_profile_id = EXCLUDED.workos_profile_id,
            idp_id = EXCLUDED.idp_id,
            first_name = EXCLUDED.first_name,
            last_name = EXCLUDED.last_name,
            last_sign_in_at = now()`,
    sql`
      INSERT INTO sessions (token_hash, user_id, expires_at)
      SELECT ${tokenHash}, id, now() + make_interval(secs => ${SESSION_MAX_AGE})
        FROM users
       WHERE organization_id = ${organizationId} AND email = ${email}`,
  ]);

  const response = home(request);
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
