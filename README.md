# WorkOS SSO + Neon example

A Next.js app that signs users in with the [WorkOS SSO API](https://workos.com/docs/sso) and keeps users, organizations, and sessions in Lakebase Postgres on [Neon](https://neon.com). The [WorkOS sync engine](https://github.com/workos/sync-engine) runs on the same Neon branch as a Neon Function and mirrors SSO connections, organization domains, and directory users into a `workos` schema.

For a step-by-step walkthrough, see the Neon guide [Implement SAML and OIDC SSO with WorkOS and Lakebase Postgres](https://neon.com/docs/guides/auth-workos-sso).

## How it works

1. The user enters a work email. The app finds the WorkOS organization that verified the email's domain, in the mirror or with the WorkOS API.
2. The app starts SSO with that organization ID, a random `state`, and the email as a login hint. It stores `state` and the organization ID in a short-lived cookie.
3. When a user opens the app from their identity provider, WorkOS sends them to `/sign-in` with a `connection_id`, and the app starts SSO with that connection instead.
4. `/callback` checks `state`, exchanges the code for the SSO profile, and checks that the profile comes from the organization or connection that sign-in started with.
5. If the organization's directory has removed the user, sign-in stops. Otherwise the app saves the organization and user and creates a session in one transaction.
6. Every request reads the session from Postgres. If the directory removes the user later, the app deletes their sessions.

## Prerequisites

- A [WorkOS account](https://dashboard.workos.com/signup). The staging environment includes a Test Organization with a Test Identity Provider.
- A [Neon account](https://console.neon.tech/signup), the [Neon CLI](https://neon.com/docs/cli/install) 9.23.0 or later, and `psql`.
- Node.js 22.11 or later.

## Set up

### 1. WorkOS

In the [WorkOS Dashboard](https://dashboard.workos.com/):

1. Copy the **Client ID** from **Applications** and an API key from **API Keys**.
2. Open your application's **Redirects** tab. Add `http://localhost:3000/callback` as a redirect URI, and set **Initiate login URI** to `http://localhost:3000/sign-in`.

### 2. Neon

```bash
npm install
cp .env.example .env.local
neon link
neon psql -- -f sql/schema.sql
```

`neon link` creates or picks a project and writes `DATABASE_URL` to `.env.local`. Add the WorkOS values to `.env.local`:

```env
WORKOS_API_KEY=sk_test_...
WORKOS_CLIENT_ID=client_...
WORKOS_REDIRECT_URI=http://localhost:3000/callback
```

### 3. The sync engine

`functions/workossync` is the [Mirror WorkOS data into Postgres](https://neon.com/functions/templates/workos-sync) template, and `neon.ts` declares it with four schedule triggers. Set its two remaining variables in `.env.local`, then deploy it:

```env
WORKOS_WEBHOOK_SECRET=placeholder
WORKOS_SYNC_STATUS_TOKEN=<output of openssl rand -hex 32>
```

```bash
neon deploy --env .env.local
```

The first backfill runs within 5 minutes and creates the `workos` schema. After that, the function polls WorkOS every minute. To check it, send the status token to the function's `/status` route. Replace `<function-host>` with the host of the function URL that `neon deploy` prints:

```bash
curl -H "Authorization: Bearer <WORKOS_SYNC_STATUS_TOKEN>" https://<function-host>/status
```

Until the `workos` schema exists, the app skips the mirror. It finds organizations with the WorkOS API and doesn't check directories.

### 4. The app

```bash
npm run dev
```

Open http://localhost:3000 and sign in with any `example.com` email. WorkOS shows the Test Identity Provider, where you can set the profile's name. To test IdP-initiated sign-in, use **Test SSO** in the WorkOS Dashboard.

## Directory Sync

To try deprovisioning, add a directory to an organization that has an SSO connection, for example a **Custom SCIM v2.0** directory, and provision users with SCIM requests. The Test Organization can't have a directory, so create another organization and add a **Test Provider** SSO connection to it.

Environments created after October 19, 2023 [delete directory users that become inactive](https://workos.com/docs/directory-sync/handle-inactive-users), so a deactivated user arrives as `dsync.user.deleted`. The mirror keeps the row in `workos.directory_users` with `_deleted_at` set and drops it from `workos.directory_users_live`, so `isDeprovisioned` in `lib/mirror.ts` checks both.

Test Identity Provider connections don't appear in the WorkOS connection list. The mirror adds them from their `connection.activated` event, and the next reconcile that reaches `connections` marks them deleted. Connections to a real identity provider stay in the mirror.

## Troubleshooting

- **`?error=organization_invalid`**: the organization has no active SSO connection.
- **`?error=invalid_state`**: the `sso_state` cookie is missing or doesn't match, for example because sign-in started in another browser or more than 10 minutes ago.
- **`?error=invalid_code`**: the code expired or was already used. Codes are valid for 5 minutes.
- **WorkOS shows an invalid redirect URI page**: `WORKOS_REDIRECT_URI` isn't in the application's redirect URIs.
- **IdP-initiated sign-in lands on the wrong page**: set the application's **Initiate login URI** to your `/sign-in` URL.

## Files

| File                            | Purpose                                                  |
| ------------------------------- | -------------------------------------------------------- |
| `app/actions.ts`                | Sign-in by email domain, and sign-out                    |
| `app/sign-in/route.ts`          | Initiate login URI for IdP-initiated logins              |
| `app/callback/route.ts`         | Code exchange, profile checks, and the Postgres writes   |
| `app/page.tsx`                  | Sign-in form, and the organization's members and mirror  |
| `lib/sso.ts`                    | Starts SSO with an organization or a connection          |
| `lib/session.ts`                | Session tokens and `getSession()`                        |
| `lib/mirror.ts`                 | Queries against the sync engine's `workos` schema        |
| `sql/schema.sql`                | `organizations`, `users`, and `sessions` tables          |
| `functions/workossync/index.ts` | The sync engine as a Neon Function                       |
| `neon.ts`                       | The function, its environment, and its schedule triggers |
