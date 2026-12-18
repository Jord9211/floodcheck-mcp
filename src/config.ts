export const DEFAULT_API_BASE_URL = "https://api.floodcheck.us";
export const DEFAULT_RAPIDAPI_BASE_URL = "https://floodcheck-api-v1-1.p.rapidapi.com";
export const DEFAULT_RAPIDAPI_HOST = "floodcheck-api-v1-1.p.rapidapi.com";
export const DEFAULT_ORIGIN_BASE_URL = "https://floodcheck-api-89853981163.us-east4.run.app";
/** @deprecated Use DEFAULT_ORIGIN_BASE_URL (now hosted on Google Cloud Run). */
export const DEFAULT_RAILWAY_BASE_URL = DEFAULT_ORIGIN_BASE_URL;
export const DEFAULT_TIMEOUT_MS = 30_000;

export type AuthMode = "api_key" | "rapidapi" | "direct";

export interface FloodCheckMcpConfig {
  baseUrl: string;
  mode: AuthMode;
  headers: Record<string, string>;
  timeoutMs: number;
}

function cleanEnv(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function resolveFloodCheckConfig(
  env: Record<string, string | undefined> = process.env,
  overrideTimeoutMs?: number
): FloodCheckMcpConfig {
  const baseUrlEnv = cleanEnv(env.FLOODCHECK_BASE_URL);
  const directApiKey = cleanEnv(env.FLOODCHECK_API_KEY);
  const rapidApiKey = cleanEnv(env.FLOODCHECK_RAPIDAPI_KEY);
  const rapidApiHost = cleanEnv(env.FLOODCHECK_RAPIDAPI_HOST) ?? DEFAULT_RAPIDAPI_HOST;
  const appSecret = cleanEnv(env.FLOODCHECK_APP_SECRET);

  const parsedTimeout = Number(cleanEnv(env.FLOODCHECK_TIMEOUT_MS));
  const timeoutMs =
    overrideTimeoutMs ??
    (Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_TIMEOUT_MS);

  const prefersDirectOrigin =
    Boolean(appSecret) &&
    ((!directApiKey && !rapidApiKey) ||
      Boolean(baseUrlEnv?.includes("run.app")) ||
      Boolean(baseUrlEnv?.includes("railway.app")));

  if (prefersDirectOrigin && appSecret) {
    return {
      baseUrl: (baseUrlEnv ?? DEFAULT_ORIGIN_BASE_URL).replace(/\/+$/, ""),
      mode: "direct",
      headers: {
        Accept: "application/json",
        "X-Web-App-Secret": appSecret,
      },
      timeoutMs,
    };
  }

  const prefersRapidApi =
    Boolean(rapidApiKey) && (!directApiKey || Boolean(baseUrlEnv?.includes("rapidapi.com")));

  if (prefersRapidApi && rapidApiKey) {
    return {
      baseUrl: (baseUrlEnv ?? DEFAULT_RAPIDAPI_BASE_URL).replace(/\/+$/, ""),
      mode: "rapidapi",
      headers: {
        Accept: "application/json",
        "X-RapidAPI-Key": rapidApiKey,
        "X-RapidAPI-Host": rapidApiHost,
      },
      timeoutMs,
    };
  }

  if (directApiKey) {
    return {
      baseUrl: (baseUrlEnv ?? DEFAULT_API_BASE_URL).replace(/\/+$/, ""),
      mode: "api_key",
      headers: {
        Accept: "application/json",
        "X-API-Key": directApiKey,
      },
      timeoutMs,
    };
  }

  throw new Error(
    "FloodCheck credentials not configured. Set FLOODCHECK_API_KEY (direct https://api.floodcheck.us gateway), " +
      "FLOODCHECK_RAPIDAPI_KEY (RapidAPI gateway), or FLOODCHECK_APP_SECRET with FLOODCHECK_BASE_URL=https://floodcheck-api-89853981163.us-east4.run.app."
  );
}
