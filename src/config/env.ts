import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  EMS_API_BASE_URL: z
    .string()
    .trim()
    .url("EMS_API_BASE_URL must be a valid URL")
    .default("http://localhost:3000/api")
    .transform((url) => url.replace(/\/+$/, "")),

  MCP_HOST: z.string().trim().min(1).default("127.0.0.1"),

  MCP_PORT: z.coerce
    .number()
    .int()
    .min(1, "MCP_PORT must be between 1 and 65535")
    .max(65535, "MCP_PORT must be between 1 and 65535")
    .default(3001),

  EMS_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60000)
    .default(10000),

  EMS_ACCESS_TOKEN: z
    .string()
    .optional()
    .transform((val) => {
      const cleaned = val?.replace(/^Bearer\s+/i, "").trim();
      return cleaned && cleaned.length > 0 ? cleaned : undefined;
    }),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "env"}:${issue.message}`)
    .join(";");
  console.error(`Invalid environment configuration: ${details}`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
