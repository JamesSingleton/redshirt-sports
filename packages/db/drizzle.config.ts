import { defineConfig } from "drizzle-kit";

import { loadCliEnv } from "./cli/cli-env";
import { keys } from "./keys";

loadCliEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "../../supabase/migrations",
  dbCredentials: {
    url: keys().DATABASE_URL,
  },
});
