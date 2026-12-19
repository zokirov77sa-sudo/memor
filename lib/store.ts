import { Redis } from "@upstash/redis";
import { promises as fs } from "fs";
import path from "path";
import os from "os";
import type { SystemDoc } from "./dna";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

const dir = process.env.VERCEL ? path.join(os.tmpdir(), "memor") : path.join(process.cwd(), ".data");
const file = (slug: string) => path.join(dir, `${slug.replace(/[^a-z0-9-]/g, "")}.json`);

export async function getSystem(slug: string): Promise<SystemDoc | null> {
  if (redis) return (await redis.get<SystemDoc>(`sys:${slug}`)) ?? null;
  try { return JSON.parse(await fs.readFile(file(slug), "utf8")); } catch { return null; }
}

export async function saveSystem(doc: SystemDoc): Promise<void> {
  if (redis) { await redis.set(`sys:${doc.slug}`, doc); await redis.lrem("systems", 0, doc.slug); await redis.lpush("systems", doc.slug); return; }
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file(doc.slug), JSON.stringify(doc));
}

export async function slugTaken(slug: string) {
  return (await getSystem(slug)) !== null;
}

/** Kichik kalit-qiymat (masalan, Telegram chat → tizim bog'lanishi). */
export async function kvGet(key: string): Promise<string | null> {
  if (redis) return (await redis.get<string>(`kv:${key}`)) ?? null;
  try { return JSON.parse(await fs.readFile(path.join(dir, `kv-${key.replace(/[^a-z0-9-]/gi, "_")}.json`), "utf8")); } catch { return null; }
}
export async function kvSet(key: string, value: string): Promise<void> {
  if (redis) { await redis.set(`kv:${key}`, value); return; }
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `kv-${key.replace(/[^a-z0-9-]/gi, "_")}.json`), JSON.stringify(value));
}
export async function latestSlug(): Promise<string | null> {
  if (redis) return ((await redis.lindex("systems", 0)) as string | null) ?? null;
  try {
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json") && !f.startsWith("kv-"));
    const stats = await Promise.all(files.map(async (f) => ({ f, t: (await fs.stat(path.join(dir, f))).mtimeMs })));
    return stats.sort((a, b) => b.t - a.t)[0]?.f.replace(/\.json$/, "") ?? null;
  } catch { return null; }
}

export const storageMode = redis ? "redis" : "file";
