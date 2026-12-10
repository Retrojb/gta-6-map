import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "gta6-tracker",
    entrypoint,
    compatibilityDate: "2026-12-07",
    observability: { enabled: true },
    // Workers Custom Domain: cf deploy creates the DNS record and certificate in the retro-jb.com zone.
    // Nothing else (dashboard, Terraform) should manage a gta6 record. See proj-docs/decisions/0001.
    domains: ["gta6.retro-jb.com"],
    assets: {
      notFoundHandling: "single-page-application",
      // Only API calls reach the Worker; everything else is a static asset.
      runWorkerFirst: ["/api/*"],
    },
    // The Worker reaches its own Durable Object through ctx.exports.GroupRoom; no env binding needed.
    exports: {
      GroupRoom: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      // Rate limits are per Cloudflare location and approximate. Namespace ids must be unique in your account.
      // Creating and joining groups, keyed by client IP (there is no account to key on).
      JOIN_LIMITER: bindings.rateLimit({ namespace: "6001", simple: { limit: 10, period: 60 } }),
      // Reads and uploads, keyed by group code.
      SYNC_LIMITER: bindings.rateLimit({ namespace: "6002", simple: { limit: 120, period: 60 } }),
    },
  },
});
