import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Next.js stores local secrets in .env.local, while Prisma CLI only reads .env by default.
// Load .env.local (then .env) using Node's built-in loadEnvFile so prisma migrate/push work seamlessly.
for (const filename of [".env.local", ".env"]) {
  const fullPath = path.join(process.cwd(), filename);
  if (fs.existsSync(fullPath)) {
    process.loadEnvFile(fullPath);
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrations use DIRECT_URL (Supabase Session/Direct port 5432) when set,
    // falling back to DATABASE_URL (Supabase Transaction pooler port 6543).
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
