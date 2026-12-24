"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { findOrganizationByDomain } from "@/lib/mirror";
import { hashToken, SESSION_COOKIE } from "@/lib/session";
import { startSso } from "@/lib/sso";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const domain = email.split("@")[1];
  if (!domain) redirect("/?error=invalid_email");

  const organization = await findOrganizationByDomain(domain);
  if (!organization) redirect("/?error=no_sso");

  redirect(await startSso({ organization }, email));
}

export async function signOut() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await sql`DELETE FROM sessions WHERE token_hash = ${hashToken(token)}`;
  cookieStore.delete(SESSION_COOKIE);
  redirect("/");
}
