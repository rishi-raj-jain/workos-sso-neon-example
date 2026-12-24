import { Suspense } from "react";
import { signIn, signOut } from "./actions";
import { sql } from "@/lib/db";
import { getConnections, getDirectoryUsers } from "@/lib/mirror";
import { getSession, type Session } from "@/lib/session";

const ERRORS: Record<string, string> = {
  invalid_email: "Enter a work email address.",
  no_sso: "No organization has SSO set up for that email domain.",
  organization_invalid: "Your organization hasn't finished setting up SSO.",
  invalid_state: "The sign-in link expired or was opened in another browser. Try again.",
  invalid_code: "The sign-in code expired or was already used. Try again.",
  no_organization: "That SSO connection doesn't belong to an organization.",
  wrong_organization: "That account belongs to a different organization.",
  deprovisioned: "Your organization's directory has deactivated this account.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-xl p-8">
      <Suspense fallback={<p>Loading…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// getSession() reads the session cookie, so this part renders per request.
async function Content({ searchParams }: { searchParams: SearchParams }) {
  const session = await getSession();
  if (session) return <Dashboard session={session} />;

  const { error } = await searchParams;
  const code = typeof error === "string" ? error : undefined;

  return (
    <>
      <h1 className="text-2xl font-semibold">WorkOS SSO + Neon example</h1>
      <p className="mt-2 text-neutral-600">
        Sign in with your work email. The app finds your organization from the email domain and
        sends you to its identity provider.
      </p>
      {code && (
        <p role="alert" data-testid="error" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">
          {ERRORS[code] ?? `Sign-in failed: ${code}`}
        </p>
      )}
      <form action={signIn} className="mt-6 flex gap-2">
        <input
          name="email"
          type="email"
          required
          placeholder="you@example.com"
          className="flex-1 rounded border px-3 py-2"
        />
        <button className="rounded bg-black px-4 py-2 text-white">Continue with SSO</button>
      </form>
    </>
  );
}

async function Dashboard({ session }: { session: Session }) {
  const [members, connections, directoryUsers] = await Promise.all([
    sql`
      SELECT email, first_name, last_name, last_sign_in_at FROM users
       WHERE organization_id = ${session.organizationId}
       ORDER BY last_sign_in_at DESC`,
    getConnections(session.organizationId),
    getDirectoryUsers(session.organizationId),
  ]);

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold" data-testid="organization">
          {session.organizationName}
        </h1>
        <form action={signOut}>
          <button className="text-sm underline">Sign out</button>
        </form>
      </header>
      <p className="mt-1 text-sm text-neutral-600" data-testid="user">
        Signed in as {session.email}
      </p>

      <h2 className="mt-8 font-semibold">Members</h2>
      <p className="text-sm text-neutral-500">People who signed in with SSO, from the users table.</p>
      <ul className="mt-2 divide-y rounded border text-sm" data-testid="members">
        {members.map((m) => (
          <li key={m.email} className="flex justify-between px-3 py-2">
            <span>{[m.first_name, m.last_name].filter(Boolean).join(" ") || m.email}</span>
            <span className="text-neutral-500">{m.email}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-semibold">SSO connections</h2>
      {connections === null ? (
        <p className="text-sm text-neutral-500">Deploy the Sync Engine to list connections.</p>
      ) : connections.length === 0 ? (
        <p className="text-sm text-neutral-500">No connections in the mirror.</p>
      ) : (
        <ul className="mt-2 divide-y rounded border text-sm" data-testid="connections">
          {connections.map((c) => (
            <li key={c.id} className="flex justify-between px-3 py-2">
              <span>{c.name}</span>
              <span className="text-neutral-500">
                {c.connection_type} · {c.state}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-semibold">Directory users</h2>
      {directoryUsers === null ? (
        <p className="text-sm text-neutral-500">Deploy the Sync Engine to list directory users.</p>
      ) : directoryUsers.length === 0 ? (
        <p className="text-sm text-neutral-500">No directory users in the mirror.</p>
      ) : (
        <ul className="mt-2 divide-y rounded border text-sm" data-testid="directory-users">
          {directoryUsers.map((u) => (
            <li key={u.email} className="flex justify-between px-3 py-2">
              <span>{u.email}</span>
              <span className="text-neutral-500">{u.state}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
