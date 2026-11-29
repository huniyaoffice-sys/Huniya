import "server-only";

import { performance } from "node:perf_hooks";

export async function measurePerformance(stage, operation) {
  if (process.env.PERF_TIMING !== "1") return operation();

  const startedAt = performance.now();
  try {
    return await operation();
  } finally {
    const durationMs = Math.round((performance.now() - startedAt) * 10) / 10;
    console.info(`[PERF] stage=${stage} duration_ms=${durationMs}`);
  }
}

export function logPerformanceFlag(stage, value) {
  if (process.env.PERF_TIMING !== "1") return;
  console.info(`[PERF] stage=${stage} value=${value ? "true" : "false"}`);
}
