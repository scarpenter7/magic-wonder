import { defineConfig } from 'vitest/config';

// The Midjourney set's pictures (src/ui/artdata.ts, about 27 MB as WebP) make the first import in a test file slow,
// so a test that is the first to draw with them gets more than the default 5 seconds.
export default defineConfig({ test: { testTimeout: 30000, setupFiles: ['test/setup.ts'] } });
