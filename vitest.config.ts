import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/worker/test/**/*.test.ts", "apps/web/test/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
    // Tes database (packages/db/test/rls.test.ts) membuat database sementara; beri waktu lebih.
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
