import { fileURLToPath } from 'node:url';

// Vitest itself comes from the extension's node_modules; run through `./dev.sh mcp`.
export default {
  resolve: { alias: { vitest: fileURLToPath(new URL('../../extension/node_modules/vitest', import.meta.url)) } },
  test: { environment: 'node', include: ['**/*.test.js'], testTimeout: 20000 },
};
