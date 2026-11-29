import type { NextConfig } from "next"

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "sharp"],
  poweredByHeader: false,
  devIndicators: false,
  experimental: {
    // A stale persistent Turbopack cache in .next/dev made every request look like a change
    // ("HMR hash mismatch"), so the browser reloaded forever until .next was deleted.
    // Starting from a fresh in-memory cache costs a slower first compile but cannot carry that state over.
    turbopackFileSystemCacheForDev: false,
  },
  outputFileTracingExcludes: {
    "/*": ["./.last-walk/**/*", "./.pnpm-store/**/*", "./test-results/**/*"],
  },
}

export default config
