// Minimal typing for Vercel/Node's process.env (avoids an extra @types/node dependency).
declare const process: { env: Record<string, string | undefined> };

export function env(name: string): string | undefined {
  return process.env[name];
}
