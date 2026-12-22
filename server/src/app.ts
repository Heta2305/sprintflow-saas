import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { handleDodoWebhook } from './controllers/billingController.js';
import { AppError, getDuplicateKeyMessage, isDuplicateKeyError } from './utils/errors.js';
import authRoutes from './routes/authRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import auditLogRoutes from './routes/auditLogRoutes.js';
import billingRoutes from './routes/billingRoutes.js';
import inviteRoutes from './routes/inviteRoutes.js';
import monitorRoutes from './routes/monitorRoutes.js';
import orgRoutes from './routes/orgRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import publicTicketRoutes from './routes/publicTicketRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet());
const clientOrigin = env.CLIENT_URL.trim().replace(/\/+$/, '');
app.use(cors({ origin: clientOrigin, credentials: true }));

// Raw body must be preserved for Standard Webhooks HMAC verification before express.json()
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), handleDodoWebhook);

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

const FIFTEEN_MIN_MS = 15 * 60 * 1000;

const authLimiter = rateLimit({
  windowMs: FIFTEEN_MIN_MS,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication requests, please try again later.' },
});

const publicLimiter = rateLimit({
  windowMs: FIFTEEN_MIN_MS,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests, please try again later.' },
});

const aiLimiter = rateLimit({
  windowMs: FIFTEEN_MIN_MS,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many AI requests, please try again later.' },
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use('/api/public', publicLimiter, publicTicketRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/orgs', orgRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/monitors', monitorRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.details ?? {}),
    });
    return;
  }

  if (isDuplicateKeyError(err)) {
    res.status(409).json({ message: getDuplicateKeyMessage(err) });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ message });
});
