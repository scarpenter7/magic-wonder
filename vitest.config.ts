import os from 'node:os';
import { defineConfig } from 'vitest/config';

// The Midjourney set's pictures (src/ui/artdata.ts, about 27 MB as WebP) make the first import in a test file slow,
// so a test that is the first to draw with them gets more than the default 5 seconds.

// Workers: Vitest's own default is one fewer than the cores, which on a 2-core machine is a single worker, so the
// test files ran one at a time. Use every core instead, as far as memory allows (VITEST_WORKERS=n overrides it).
// Heap cap: left alone, a worker on a UI test file grows to about 5 GB before Node collects garbage, and two of them
// ran a 6 GB machine out of memory. Capped, the same file peaks near 1.1 GB and runs a little faster.
const HEAP_MB = 1536;
const limit = process.constrainedMemory?.() ?? 0;
const memMb = Math.min(os.totalmem(), limit > 0 ? limit : Infinity) / 2 ** 20;
const byMemory = Math.floor((memMb - 1024) / (HEAP_MB + 512)); // 1 GB for Vitest itself, the cap plus overhead for each worker
const workers = Number(process.env.VITEST_WORKERS) || Math.max(1, Math.min(os.availableParallelism(), byMemory));

export default defineConfig({
  test: {
    testTimeout: 30000,
    maxWorkers: workers,
    minWorkers: workers,
    poolOptions: { forks: { execArgv: [`--max-old-space-size=${HEAP_MB}`] } },
  },
});
