import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // Database integration tests run separately: npm run test:db (vitest.db.config.ts).
    exclude: ["node_modules/**", "contracts/**", ".next/**", "**/*.integration.test.ts"],
  },
});
