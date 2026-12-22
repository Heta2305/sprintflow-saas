import 'dotenv/config';
import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

const optionalPort = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? undefined : v),
  z.coerce.number().int().positive().optional()
);

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  SMTP_HOST: optionalString,
  SMTP_PORT: optionalPort,
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  EMAIL_FROM: optionalString,
  BREVO_API_KEY: optionalString,
  GEMINI_API_KEY: optionalString,
  DODO_PAYMENTS_ENV: z.enum(['test_mode', 'live_mode']).default('test_mode'),
  DODO_PAYMENTS_API_KEY: optionalString,
  DODO_PRO_PRODUCT_ID: optionalString,
  DODO_PAYMENTS_WEBHOOK_KEY: optionalString,
});

export const env = envSchema.parse(process.env);

export function getDodoBaseUrl(): string {
  return env.DODO_PAYMENTS_ENV === 'test_mode'
    ? 'https://test.dodopayments.com'
    : 'https://live.dodopayments.com';
}
