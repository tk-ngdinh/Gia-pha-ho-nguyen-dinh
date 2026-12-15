// Kết nối D1 trong Worker (cả `astro dev` lẫn production).
import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';

import * as schema from './schema';

export type Db = ReturnType<typeof getDb>;

export function getDb() {
  return drizzle(env.DB, { schema });
}
