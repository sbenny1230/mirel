// Server-side helpers shared by the reminder Edge Functions: calling
// service-role-only database functions through PostgREST, and checking that a
// request carries one of the project's secret keys.

type Fetch = typeof fetch;

export interface ServiceConfig {
  /** SUPABASE_URL */
  url: string;
  /** A secret key (sb_secret_...) or the legacy service_role JWT. */
  serviceKey: string;
  fetch: Fetch;
}

/** Calls a Postgres function through PostgREST as the service role. */
export async function callRpc(config: ServiceConfig, name: string, args: Record<string, unknown>): Promise<unknown> {
  const headers: Record<string, string> = {
    apikey: config.serviceKey,
    'Content-Type': 'application/json',
  };
  // Legacy service_role keys are JWTs and also go in Authorization. New
  // sb_secret_ keys are not JWTs and must only be sent as `apikey`.
  if (!config.serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${config.serviceKey}`;
  }
  const response = await config.fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    // Status only: the body could echo arguments such as email addresses.
    throw new Error(`rpc ${name} failed with status ${String(response.status)}`);
  }
  const text = await response.text();
  return text === '' ? null : (JSON.parse(text) as unknown);
}

/**
 * Reads the project's secret keys from the Edge Function environment:
 * SUPABASE_SECRET_KEYS (a JSON object of name → key) and, for older projects,
 * SUPABASE_SERVICE_ROLE_KEY. Returns them with the preferred key first.
 */
export function readServiceKeys(env: (name: string) => string | undefined): string[] {
  const keys: string[] = [];
  const json = env('SUPABASE_SECRET_KEYS');
  if (json) {
    try {
      const parsed = JSON.parse(json) as unknown;
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const ordered = ['default', ...Object.keys(record).filter((name) => name !== 'default')];
        for (const name of ordered) {
          const value = record[name];
          if (typeof value === 'string' && value !== '') keys.push(value);
        }
      }
    } catch {
      // Malformed: fall through to the legacy key.
    }
  }
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) keys.push(legacy);
  return keys;
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i % right.length] ?? 0);
  }
  return diff === 0;
}

/** True when the request's `apikey` header is one of the project's secret keys. */
export function hasServiceKey(request: Request, serviceKeys: readonly string[]): boolean {
  const presented = request.headers.get('apikey');
  if (!presented) return false;
  let match = false;
  for (const key of serviceKeys) {
    // Compare against every key so timing doesn't reveal which one matched.
    if (constantTimeEqual(presented, key)) match = true;
  }
  return match;
}
