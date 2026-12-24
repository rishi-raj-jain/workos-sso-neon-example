import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  functions: {
    workossync: {
      name: "Mirror WorkOS data into Postgres",
      source: "./functions/workossync/index.ts",
      env: {
        WORKOS_API_KEY: { value: process.env.WORKOS_API_KEY, required: true },
        WORKOS_WEBHOOK_SECRET: {
          value: process.env.WORKOS_WEBHOOK_SECRET,
          required: true,
        },
        WORKOS_SYNC_STATUS_TOKEN: {
          value: process.env.WORKOS_SYNC_STATUS_TOKEN,
          required: true,
        },
      },
    },
  },
  triggers: {
    "workos-tick": {
      type: "schedule",
      function: "workossync",
      cron: "* * * * *",
      functionPath: "/tick",
    },
    "workos-backfill": {
      type: "schedule",
      function: "workossync",
      cron: "*/5 * * * *",
      functionPath: "/backfill",
    },
    "workos-reconcile": {
      type: "schedule",
      function: "workossync",
      cron: "30 * * * *",
      functionPath: "/reconcile",
    },
    "workos-reconcile-fresh": {
      type: "schedule",
      function: "workossync",
      cron: "0 3 * * 0",
      functionPath: "/reconcile/fresh",
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
