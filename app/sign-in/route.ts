import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { startSso } from "@/lib/sso";

// The Initiate login URI in WorkOS Dashboard > Redirects. When a user opens the
// app from their identity provider, WorkOS sends them here with `connection_id`.
export async function GET(request: NextRequest) {
  const connection = request.nextUrl.searchParams.get("connection_id");
  if (!connection) redirect("/");

  redirect(await startSso({ connection }));
}
