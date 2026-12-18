// The small part of the Deno runtime API the Edge Functions use. Declared
// here so the functions also type-check with the app's TypeScript setup.

interface DenoRuntime {
  env: { get: (name: string) => string | undefined };
  serve: (handler: (request: Request) => Promise<Response>) => unknown;
}

export const deno = (globalThis as unknown as { Deno: DenoRuntime }).Deno;

export function env(name: string): string | undefined {
  return deno.env.get(name);
}

export function requireEnv(name: string): string {
  const value = env(name);
  if (!value) throw new Error(`missing environment variable ${name}`);
  return value;
}
