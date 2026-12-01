// One-time setup: applies db/schema.sql and creates the first round if none exists.
// Run with: npm run db:setup   (reads DATABASE_URL from .env.local)
import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is missing. Run `vercel env pull .env.local` first.');
  process.exit(1);
}

const sql = neon(url);
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
const statements = schema
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

for (const stmt of statements) {
  await sql.query(stmt);
}
console.log(`✅ Applied ${statements.length} schema statements`);

const [{ n }] = await sql.query('select count(*)::int as n from rounds');
if (n === 0) {
  const d = new Date();
  const pad = (x) => String(x).padStart(2, '0');
  const title = `Coffee run ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  await sql.query("insert into rounds (title, status) values ($1, 'OPEN')", [title]);
  console.log(`✅ Created first round: ${title}`);
} else {
  console.log(`ℹ️ ${n} round(s) already exist; nothing to create`);
}
