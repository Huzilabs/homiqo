// Cloudflare Workers build (OpenNext). Vercel's free plan blocked the store on 22 Dec 2026 (CPU limit),
// so the site runs on Cloudflare Workers Paid ($5/month). Cached pages live in KV.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import kvNextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/kv-next-tag-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

const config = defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  tagCache: kvNextTagCache,
  queue: memoryQueue,
});
// `npm run build` is the OpenNext build (Cloudflare runs it); OpenNext itself must run plain `next build`
config.buildCommand = "npm run next:build";
export default config;
