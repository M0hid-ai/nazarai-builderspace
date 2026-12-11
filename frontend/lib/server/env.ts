import "server-only";

/**
 * Server-only configuration. Secrets here must NEVER use the NEXT_PUBLIC_ prefix.
 * Each getter throws a ConfigError naming the missing variable, which routes map to 503.
 */
export class ConfigError extends Error {
  constructor(public variable: string) {
    super(`Server is missing configuration: ${variable}`);
  }
}

function required(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) throw new ConfigError(name);
  return v.trim();
}

export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  mlServiceUrl: () => required("ML_SERVICE_URL").replace(/\/+$/, ""),
  mlServiceApiKey: () => process.env.ML_SERVICE_API_KEY?.trim() ?? "",
  /** Gemini on Vertex AI (patient report wording). Model IDs come only from the environment. */
  vertexApiKey: () => process.env.VERTEX_API_KEY?.trim() ?? "",
  vertexProject: () => process.env.VERTEX_PROJECT?.trim() ?? "",
  vertexLocation: () => process.env.VERTEX_LOCATION?.trim() || "global",
  geminiModel: () => process.env.GEMINI_MODEL?.trim() ?? "",
  geminiFallbackModel: () => process.env.GEMINI_FALLBACK_MODEL?.trim() ?? "",
  geminiTimeoutMs: () => Math.max(10_000, Number(process.env.GEMINI_TIMEOUT_MS) || 15_000),
  geminiConfigured: () =>
    Boolean(process.env.VERTEX_API_KEY?.trim() && process.env.VERTEX_PROJECT?.trim() && process.env.GEMINI_MODEL?.trim()),
  /** MedSigLIP second reader on the ML service (runs after the response; can only escalate). */
  secondReaderEnabled: () => process.env.SECOND_READER_ENABLED?.trim() === "true",
  /** A screening this recent, graded and not yet read, still has a second read on the way. */
  secondReadPending: (s: { quality_ok: boolean; second_read_at: string | null; created_at: string }) =>
    process.env.SECOND_READER_ENABLED?.trim() === "true" &&
    s.quality_ok && !s.second_read_at && Date.now() - new Date(s.created_at).getTime() < 120_000,
  /** Voice counsellor: the Cloud Run relay to Gemini Live, and the secret both sides use to sign tickets. */
  liveRelayUrl: () => (process.env.LIVE_RELAY_URL?.trim() ?? "").replace(/\/+$/, ""),
  liveTicketSecret: () => process.env.LIVE_TICKET_SECRET?.trim() ?? "",
  liveConfigured: () => Boolean(process.env.LIVE_RELAY_URL?.trim() && process.env.LIVE_TICKET_SECRET?.trim()),
  /** Development-only escape hatch to display results from the UNTRAINED pipeline-test model. */
  allowUntrainedModel: () => process.env.NODE_ENV !== "production" && process.env.ALLOW_UNTRAINED_MODEL === "true",
  storageBucket: () => process.env.SUPABASE_STORAGE_BUCKET?.trim() || "retina-uploads",
};

export function configStatus(): { ok: boolean; missing: string[] } {
  const names = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "ML_SERVICE_URL"];
  if (process.env.NODE_ENV === "production") names.push("ML_SERVICE_API_KEY");
  const missing = names.filter((n) => !process.env[n]?.trim());
  return { ok: missing.length === 0, missing };
}
