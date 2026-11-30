import { defineConfig } from "@playwright/test"
import { tmpdir } from "node:os"
import { join } from "node:path"

const port = 3100
const origin = "http://localhost:" + port
export default defineConfig({
  testDir:"./tests/e2e", timeout:90_000, workers:1,
  // Artifacts and test data stay outside the project the dev server watches.
  outputDir:join(tmpdir(),"last-walk-playwright"),
  use:{ baseURL:origin, channel:process.env.PLAYWRIGHT_CHANNEL || undefined, trace:"retain-on-failure" },
  webServer:process.env.PLAYWRIGHT_EXTERNAL_SERVER ? undefined : {
    command:"node node_modules/next/dist/bin/next dev --hostname localhost --port " + port,
    url:origin + "/api/auth/mode",
    timeout:120_000,
    env:{
      APP_ORIGIN:origin, AI_PROVIDER:"mock", NEXT_PUBLIC_SUPABASE_URL:"",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"", SUPABASE_SECRET_KEY:"", SUPABASE_SERVICE_ROLE_KEY:"",
      LAST_WALK_LOCAL_DIR:join(tmpdir(),"last-walk-e2e-" + process.pid),
    },
  },
})
