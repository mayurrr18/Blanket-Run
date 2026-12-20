import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  createAuthMiddleware,
  requireRoles,
  signSessionToken,
  toPublicUser,
  type AuthedRequest,
} from './server/auth';
import { verifyPassword } from './server/seed';
import {
  BlanketRunStore,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from './server/store';
import type { DeliveryStatus, District, ItemType, RequestPriority, UserRole } from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
const store = new BlanketRunStore();
const requireAuth = createAuthMiddleware((id) => store.getUserById(id));

app.use(express.json({ limit: '1mb' }));

// Validation schemas
const itemTypeSchema = z.enum([
  'Blankets',
  'Winter Coats',
  'Thermal Kits',
  'Sleeping Bags',
  'Socks & Gloves',
]);
const districtSchema = z.enum(['Rohini', 'Yamuna Bazaar', 'Dwarka', 'Noida Sec 18', 'Connaught Place']);
const prioritySchema = z.enum(['Critical', 'High', 'Standard']);
const roleSchema = z.enum(['donor', 'centre', 'volunteer', 'admin']);
const deliveryStatusSchema = z.enum([
  'Available',
  'Reserved',
  'Picked Up',
  'In Transit',
  'Delivered',
  'Cancelled',
]);

function handleError(err: unknown, res: Response) {
  if (err instanceof ConflictError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code, ...err.details });
    return;
  }
  if (err instanceof NotFoundError || err instanceof ValidationError || err instanceof ForbiddenError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues[0]?.message || 'Invalid request payload.', issues: err.issues });
    return;
  }
  res.status(500).json({ error: 'Unexpected server error occurred.' });
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', runtime: 'express-atomic-store' });
});

// Public auth endpoints
app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const { email, password } = schema.parse(req.body);
    const user = store.getUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signSessionToken(user);
    res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    handleError(err, res);
  }
});

// Seamless demo role switching for reviewers & hackathon judges
app.post('/api/auth/demo-switch', (req: Request, res: Response) => {
  try {
    const schema = z.object({ role: roleSchema });
    const { role } = schema.parse(req.body);
    const user = store.getUserByRole(role as UserRole);
    if (!user) {
      res.status(404).json({ error: `Demo user for role '${role}' not found.` });
      return;
    }
    const token = signSessionToken(user);
    res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    handleError(err, res);
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

// Dashboard & reference metadata
app.get('/api/dashboard', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json(store.getDashboardSummary());
});

app.get('/api/centres', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ centres: store.listCentres() });
});

app.get('/api/users', requireAuth, requireRoles('admin', 'centre'), (_req: AuthedRequest, res: Response) => {
  res.json({ users: store.listUsers() });
});

app.get('/api/notifications', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ notifications: store.listNotifications() });
});

app.post('/api/notifications/read-all', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ notifications: store.markAllNotificationsRead() });
});

// Donations CRUD
app.get('/api/donations', requireAuth, (req: AuthedRequest, res: Response) => {
  const donations = store.listDonations();
  // Donors see their own plus aggregate anonymized lots for transparency
  res.json({ donations, currentUserRole: req.authUser?.role });
});

app.post('/api/donations', requireAuth, requireRoles('donor', 'centre', 'admin'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      itemType: itemTypeSchema,
      description: z.string().min(3, 'Please provide a brief item description.').max(240),
      centreId: z.string().min(2),
      totalQuantity: z.number().int().positive().max(5000),
      donorName: z.string().max(100).optional(),
    });
    const payload = schema.parse(req.body);
    const donation = await store.createDonation(
      {
        itemType: payload.itemType as ItemType,
        description: payload.description,
        centreId: payload.centreId,
        totalQuantity: payload.totalQuantity,
        donorName: payload.donorName,
      },
      req.authUser!
    );
    res.status(201).json({ donation });
  } catch (err) {
    handleError(err, res);
  }
});

app.patch('/api/donations/:id', requireAuth, requireRoles('donor', 'centre', 'admin'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      description: z.string().min(3).max(240).optional(),
      centreId: z.string().min(2).optional(),
      status: z.enum(['Incoming', 'Prepared', 'Partially Allocated', 'Depleted']).optional(),
      totalQuantity: z.number().int().positive().max(5000).optional(),
    });
    const patch = schema.parse(req.body);
    const donation = await store.updateDonation(String(req.params.id), patch, req.authUser!);
    res.json({ donation });
  } catch (err) {
    handleError(err, res);
  }
});

// Shelter requests & Smart Matching
app.get('/api/requests', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ requests: store.listRequests() });
});

app.post('/api/requests', requireAuth, requireRoles('admin', 'centre'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      shelterName: z.string().min(3).max(120),
      district: districtSchema,
      itemType: itemTypeSchema,
      requiredQuantity: z.number().int().positive().max(2000),
      priority: prioritySchema,
      neededBy: z.string().min(2).max(80),
      notes: z.string().max(320).optional(),
    });
    const payload = schema.parse(req.body);
    const requestItem = await store.createRequest(
      {
        shelterName: payload.shelterName,
        district: payload.district as District,
        itemType: payload.itemType as ItemType,
        requiredQuantity: payload.requiredQuantity,
        priority: payload.priority as RequestPriority,
        neededBy: payload.neededBy,
        notes: payload.notes,
      },
      req.authUser!
    );
    res.status(201).json({ request: requestItem });
  } catch (err) {
    handleError(err, res);
  }
});

app.patch('/api/requests/:id', requireAuth, requireRoles('admin', 'centre'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      requiredQuantity: z.number().int().positive().max(2000).optional(),
      priority: prioritySchema.optional(),
      neededBy: z.string().min(2).max(80).optional(),
      notes: z.string().max(320).optional(),
      status: z.enum(['Open', 'Matched', 'Partially Fulfilled', 'Fulfilled', 'Cancelled']).optional(),
    });
    const patch = schema.parse(req.body);
    const requestItem = await store.updateRequest(String(req.params.id), patch, req.authUser!);
    res.json({ request: requestItem });
  } catch (err) {
    handleError(err, res);
  }
});

app.get('/api/requests/:id/matches', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const matches = store.getSmartMatches(String(req.params.id));
    res.json({ matches });
  } catch (err) {
    handleError(err, res);
  }
});

// Atomic Inventory Reservation
app.post('/api/reservations', requireAuth, requireRoles('admin', 'centre', 'volunteer'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      donationId: z.string().min(2),
      quantity: z.number().int().positive().max(2000),
      shelterName: z.string().min(2).max(120),
      district: districtSchema,
      requestId: z.string().optional(),
      expectedVersion: z.number().int().positive().optional(),
      idempotencyKey: z.string().max(120).optional(),
      assignVolunteer: z.boolean().optional(),
    });
    const payload = schema.parse(req.body);
    const result = await store.reserveInventory(
      {
        ...payload,
        district: payload.district as District,
      },
      req.authUser!
    );
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (err) {
    handleError(err, res);
  }
});

// Deliveries & Volunteer Claims
app.get('/api/deliveries', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ deliveries: store.listDeliveries() });
});

app.post('/api/deliveries/:id/claim', requireAuth, requireRoles('volunteer', 'admin'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      expectedVersion: z.number().int().positive().optional(),
    });
    const { expectedVersion } = schema.parse(req.body ?? {});
    const delivery = await store.claimDelivery(String(req.params.id), req.authUser!, expectedVersion);
    res.json({ delivery });
  } catch (err) {
    handleError(err, res);
  }
});

app.patch('/api/deliveries/:id/status', requireAuth, requireRoles('volunteer', 'centre', 'admin'), async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      status: deliveryStatusSchema,
      note: z.string().max(240).optional(),
      recipientName: z.string().max(120).optional(),
      conditionNote: z.string().max(240).optional(),
    });
    const { status, note, recipientName, conditionNote } = schema.parse(req.body);
    const delivery = await store.advanceDeliveryStatus(
      String(req.params.id),
      status as DeliveryStatus,
      note ?? '',
      req.authUser!,
      { recipientName, conditionNote }
    );
    res.json({ delivery });
  } catch (err) {
    handleError(err, res);
  }
});

app.get('/api/deliveries/:id/receipt', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const receipt = store.getDeliveryReceipt(String(req.params.id));
    res.json(receipt);
  } catch (err) {
    handleError(err, res);
  }
});

app.get('/api/network/topology', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json(store.getNetworkTopology());
});

app.get('/api/forecast', requireAuth, (req: AuthedRequest, res: Response) => {
  try {
    const severitySchema = z.enum(['mild', 'hard', 'arctic']).default('hard');
    const severity = severitySchema.parse(req.query.severity ?? 'hard');
    res.json(store.getColdSnapForecast(severity));
  } catch (err) {
    handleError(err, res);
  }
});

// Concurrency Audit, Interactive Simulator & Automated Test Runner
app.get('/api/concurrency/events', requireAuth, (_req: AuthedRequest, res: Response) => {
  res.json({ events: store.listConcurrencyEvents() });
});

app.post('/api/concurrency/simulate', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      initialStock: z.number().int().min(1).max(500).default(10),
      requests: z
        .array(
          z.object({
            actor: z.string().min(1).max(60),
            quantity: z.number().int().min(1).max(500),
          })
        )
        .min(2)
        .max(20),
    });
    const config = schema.parse(req.body);
    const result = await store.runConcurrencySimulation({
      initialStock: config.initialStock,
      requests: config.requests,
      resetAfter: true,
    });
    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
});

app.post('/api/concurrency/compare', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const schema = z.object({
      initialStock: z.number().int().min(1).max(500).default(10),
      requests: z
        .array(
          z.object({
            actor: z.string().min(1).max(60),
            quantity: z.number().int().min(1).max(500),
          })
        )
        .min(2)
        .max(12),
    });
    const config = schema.parse(req.body);
    const comparison = await store.compareUnsafeVsAtomic(config);
    res.json(comparison);
  } catch (err) {
    handleError(err, res);
  }
});

app.post('/api/concurrency/run-tests', requireAuth, async (_req: AuthedRequest, res: Response) => {
  try {
    const suite = await store.runAutomatedTestSuite();
    res.json(suite);
  } catch (err) {
    handleError(err, res);
  }
});

// Safe demo reset (admin only)
app.post('/api/admin/reset-demo', requireAuth, requireRoles('admin'), (_req: AuthedRequest, res: Response) => {
  store.resetToSeed();
  res.json({ ok: true, summary: store.getDashboardSummary() });
});

// Error fallback for unknown API routes
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: err.message || 'Internal server error.' });
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Blanket Run server listening on http://localhost:${PORT}`);
  });
}

start();
