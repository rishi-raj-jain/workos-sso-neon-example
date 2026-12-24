import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { clientId, redirectUri, workos } from "./workos";

export const STATE_COOKIE = "sso_state";

// Every sign-in starts here, with either an organization ID (the user
// entered a work email) or a connection ID (the user started from their
// identity provider). The cookie binds the callback to this browser and
// records which organization or connection the profile must come from.
export async function startSso(
  selector: { organization: string } | { connection: string },
  loginHint?: string,
) {
  const state = randomBytes(16).toString("base64url");
  const expected = "organization" in selector ? selector.organization : selector.connection;

  (await cookies()).set(STATE_COOKIE, `${state}:${expected}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });

  return workos.sso.getAuthorizationUrl({ ...selector, clientId, redirectUri, state, loginHint });
}
