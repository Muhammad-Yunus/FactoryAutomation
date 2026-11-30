import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  generateIngestApiKey,
  hashApiKey,
  hashPassword,
  signSessionToken,
  timingSafeSecretMatch,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import { factoryStore } from './server/store.ts';
import type { UserProfile } from './src/types/factory.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
});

const windowSchema = z.object({
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
});

const stationUpdateSchema = z.object({
  stationCode: z.string().trim().min(1).max(32),
  efficiency: z.number().min(0).max(100).optional(),
  status: z.enum(['working', 'under_repair', 'to_be_repaired']).optional(),
  temperatureC: z.number().min(-40).max(300).optional(),
  cycleTimeSec: z.number().min(0.1).max(120).optional(),
});

const ingestTelemetrySchema = z.object({
  sourceSystem: z.string().trim().min(2).max(100),
  eventTime: z.string().trim().max(16).optional(),
  severity: z.enum(['nominal', 'warning', 'critical']).optional(),
  summary: z.string().trim().max(300).optional(),
  overview: z
    .object({
      workingHours: z.number().min(0).optional(),
      steamQuantity: z.number().min(0).optional(),
      staffActive: z.number().int().min(0).optional(),
      staffTotal: z.number().int().min(1).optional(),
      voltageCurrent: z.number().min(0).optional(),
      voltageMax: z.number().min(1).optional(),
      totalDevices: z.number().int().min(0).optional(),
      workingDevices: z.number().int().min(0).optional(),
      underRepairDevices: z.number().int().min(0).optional(),
      toBeRepairedDevices: z.number().int().min(0).optional(),
      lp2Completed: z.number().int().min(0).optional(),
      lp2Planned: z.number().int().min(1).optional(),
      lp3Completed: z.number().int().min(0).optional(),
      lp3Planned: z.number().int().min(1).optional(),
    })
    .optional(),
  stations: z.array(stationUpdateSchema).max(30).optional(),
});

function requireUserAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }
  req.user = user;
  next();
}

async function requireIngestApiKey(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const headerKey =
    (typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : null) ??
    (typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('ApiKey ')
      ? req.headers.authorization.slice('ApiKey '.length)
      : null);

  const rawKey = headerKey?.trim();
  if (!rawKey) {
    res.status(401).json({
      error: 'Missing Ingest API key. Provide x-api-key header or Authorization: ApiKey <key>.',
    });
    return;
  }

  const envIngestKey = process.env.INGEST_API_KEY?.trim();
  if (envIngestKey && timingSafeSecretMatch(rawKey, envIngestKey)) {
    next();
    return;
  }

  const hashed = hashApiKey(rawKey);
  const validInDb = await factoryStore.verifyDbApiKey(hashed);
  if (!validInDb) {
    res.status(403).json({ error: 'Invalid or revoked Ingest API key.' });
    return;
  }

  next();
}

async function bootstrapServer(): Promise<void> {
  await factoryStore.init();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const appUrl = process.env.APP_URL?.trim();
        if (
          (appUrl && origin === appUrl) ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin.endsWith('.run.app')
        ) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    },
  });

  // Socket.IO user authentication middleware
  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : null;
    if (!token) {
      next(new Error('Unauthorized socket connection'));
      return;
    }
    const user = verifySessionToken(token);
    if (!user) {
      next(new Error('Invalid or expired socket token'));
      return;
    }
    socket.data.user = user;
    next();
  });

  io.on('connection', async (socket) => {
    try {
      const snapshot = await factoryStore.getSnapshot();
      socket.emit('factory:snapshot', snapshot);
    } catch (err) {
      console.error('[Socket.IO] Failed to load initial snapshot:', err);
    }
  });

  // Health endpoint (non-sensitive operational metadata)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      databaseMode: factoryStore.getMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // --- USER AUTHENTICATION ROUTES ---
  app.get('/api/auth/status', async (_req, res) => {
    const hasUsers = await factoryStore.hasAnyUser();
    res.json({
      initialized: hasUsers,
      databaseMode: factoryStore.getMode(),
    });
  });

  app.post('/api/auth/bootstrap', async (req, res) => {
    const hasUsers = await factoryStore.hasAnyUser();
    if (hasUsers) {
      res.status(409).json({
        error: 'Workspace administrator already exists. Please sign in.',
      });
      return;
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const user = await factoryStore.createUser({
      name: parsed.data.name,
      email: parsed.data.email,
      role: 'admin',
      passwordHash: hashPassword(parsed.data.password),
    });

    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
      return;
    }

    const existing = await factoryStore.findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user = await factoryStore.createUser({
      name: parsed.data.name,
      email: parsed.data.email,
      role: 'operator',
      passwordHash: hashPassword(parsed.data.password),
    });

    const token = signSessionToken(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const found = await factoryStore.findUserByEmail(parsed.data.email);
    if (!found || !verifyPassword(parsed.data.password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user: UserProfile = {
      id: found.id,
      email: found.email,
      name: found.name,
      role: found.role,
    };
    const token = signSessionToken(user);
    res.json({ token, user });
  });

  app.get('/api/auth/me', requireUserAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const latest = await factoryStore.findUserById(req.user.id);
    if (!latest) {
      res.status(401).json({ error: 'Account no longer exists' });
      return;
    }
    res.json({ user: latest });
  });

  // --- PROTECTED DASHBOARD APP ROUTES (User Auth Required) ---
  app.get('/api/factory/state', requireUserAuth, async (_req, res) => {
    const snapshot = await factoryStore.getSnapshot();
    res.json(snapshot);
  });

  app.patch('/api/factory/window', requireUserAuth, async (req, res) => {
    const parsed = windowSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid time window format (HH:MM)' });
      return;
    }
    const overview = await factoryStore.updateActiveWindow(parsed.data.start, parsed.data.end);
    io.emit('factory:window', {
      activeWindowStart: overview.activeWindowStart,
      activeWindowEnd: overview.activeWindowEnd,
    });
    res.json({ overview });
  });

  // --- API KEY MANAGEMENT ROUTES (User Auth Required) ---
  app.get('/api/keys', requireUserAuth, async (_req, res) => {
    const keys = await factoryStore.listApiKeys();
    res.json({
      keys,
      envKeyConfigured: Boolean(process.env.INGEST_API_KEY?.trim()),
    });
  });

  app.post('/api/keys', requireUserAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = createApiKeySchema.safeParse(req.body);
    if (!parsed.success || !req.user) {
      res.status(400).json({ error: 'API key name is required.' });
      return;
    }
    const { rawKey, keyPrefix, keyHash } = generateIngestApiKey();
    const record = await factoryStore.createApiKey({
      name: parsed.data.name,
      keyPrefix,
      keyHash,
      createdByUserId: req.user.id,
    });
    res.status(201).json({ key: record, rawKey });
  });

  app.delete('/api/keys/:id', requireUserAuth, async (req, res) => {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid key ID.' });
      return;
    }
    const revoked = await factoryStore.revokeApiKey(id);
    if (!revoked) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    res.json({ revoked: true });
  });

  // --- EXTERNAL TELEMETRY INGEST API (API Key Auth ONLY, Separated from User Auth) ---
  app.post('/api/ingest/telemetry', requireIngestApiKey, async (req, res) => {
    const parsed = ingestTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid telemetry ingest payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    const snapshot = await factoryStore.applyIngestTelemetry(parsed.data);
    io.emit('factory:telemetry', snapshot);

    res.status(202).json({
      accepted: true,
      updatedAt: snapshot.overview.updatedAt,
      stationCount: snapshot.stations.length,
    });
  });

  app.post('/api/ingest/station/:stationCode', requireIngestApiKey, async (req, res) => {
    const stationCode = String(req.params.stationCode).trim();
    const parsed = stationUpdateSchema
      .omit({ stationCode: true })
      .extend({
        sourceSystem: z.string().trim().min(2).max(100).default('External-PLC'),
        eventTime: z.string().trim().max(16).optional(),
        severity: z.enum(['nominal', 'warning', 'critical']).optional(),
        summary: z.string().trim().max(300).optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid station telemetry payload',
        details: parsed.error.flatten(),
      });
      return;
    }

    const snapshot = await factoryStore.applyIngestTelemetry({
      sourceSystem: parsed.data.sourceSystem,
      eventTime: parsed.data.eventTime,
      severity: parsed.data.severity,
      summary:
        parsed.data.summary ?? `Station ${stationCode} telemetry updated via external ingest`,
      stations: [
        {
          stationCode,
          efficiency: parsed.data.efficiency,
          status: parsed.data.status,
          temperatureC: parsed.data.temperatureC,
          cycleTimeSec: parsed.data.cycleTimeSec,
        },
      ],
    });

    io.emit('factory:telemetry', snapshot);
    res.status(202).json({ accepted: true, updatedAt: snapshot.overview.updatedAt });
  });

  // Frontend Vite / Static Middleware
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized JSON error handler (prevents raw stack leakage in production)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Factory Automation] Unhandled request error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[Factory Automation] Server listening on http://0.0.0.0:${port}`);
  });
}

bootstrapServer().catch((err) => {
  console.error('[Factory Automation] Fatal startup error:', err);
  process.exit(1);
});
