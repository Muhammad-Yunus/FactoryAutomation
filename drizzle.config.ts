import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const dbHost = process.env.DB_HOST?.trim() ?? '';
const useSsl =
  process.env.DB_SSL === 'true' || dbHost.includes('supabase.com');

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    host: dbHost,
    port: Number.parseInt(process.env.DB_PORT ?? '5432', 10) || 5432,
    database: process.env.DB_NAME?.trim() || 'postgres',
    user: process.env.DB_USER?.trim() ?? '',
    password: process.env.DB_PASSWORD ?? '',
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  },
});
