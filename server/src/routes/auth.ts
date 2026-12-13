import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db.js';
import { requireAuth, signToken, logAudit, type AuthRequest } from '../middleware/auth.js';
import { addSseClient, removeSseClient } from '../realtime.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  expectedRole: z.enum(['student', 'admin', 'driver']).optional(),
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required' });
    return;
  }

  const { email, password, expectedRole } = parsed.data;
  const user = db
    .prepare('SELECT * FROM users WHERE lower(email) = lower(?)')
    .get(email.trim()) as
    | {
        id: string;
        email: string;
        password_hash: string;
        role: 'student' | 'admin' | 'driver';
        full_name: string;
        phone: string | null;
        avatar_url: string | null;
        is_active: number;
      }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'Account is deactivated. Contact Transport Admin.' });
    return;
  }

  if (expectedRole && user.role !== expectedRole) {
    res.status(403).json({
      error: `This portal is for ${expectedRole.toUpperCase()} accounts. Your account role is ${user.role.toUpperCase()}.`,
    });
    return;
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name,
  });

  logAudit(user.id, user.role, 'LOGIN', 'user', user.id, { email: user.email });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
      phone: user.phone,
      avatarUrl: user.avatar_url,
    },
  });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = db
    .prepare('SELECT id, email, role, full_name, phone, avatar_url FROM users WHERE id = ?')
    .get(req.user!.userId) as
    | {
        id: string;
        email: string;
        role: string;
        full_name: string;
        phone: string | null;
        avatar_url: string | null;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.full_name,
    phone: user.phone,
    avatarUrl: user.avatar_url,
  });
});

authRouter.get('/events', requireAuth, (req: AuthRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const clientId = uuidv4();
  addSseClient({
    id: clientId,
    userId: req.user!.userId,
    role: req.user!.role,
    res,
  });

  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, role: req.user!.role })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeSseClient(clientId);
  });
});
