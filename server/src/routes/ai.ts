import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);

function getAiProvider(): { configured: boolean; provider: 'gemini' | 'openai' | null } {
  if (process.env.GEMINI_API_KEY) return { configured: true, provider: 'gemini' };
  if (process.env.OPENAI_API_KEY) return { configured: true, provider: 'openai' };
  return { configured: false, provider: null };
}

aiRouter.get('/status', (_req, res) => {
  res.json(getAiProvider());
});

const chatSchema = z.object({
  message: z.string().min(1).max(1000),
});

function buildScopedContext(userId: string, role: string): string {
  const announcements = db
    .prepare('SELECT title, message, priority, created_at FROM announcements ORDER BY created_at DESC LIMIT 5')
    .all();

  if (role === 'student') {
    const student = db
      .prepare(
        `SELECT s.register_number, s.department, s.year_of_study, s.bus_card_status,
                u.full_name, b.bus_number, b.current_status as bus_status,
                r.route_code, r.route_name, r.morning_departure, r.evening_departure,
                rs.stop_name, rs.pickup_time,
                bf.total_fee, bf.amount_paid, bf.status as fee_status, bf.due_date
         FROM students s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN student_bus_assignments a ON a.student_id = s.id
         LEFT JOIN buses b ON b.id = a.bus_id
         LEFT JOIN routes r ON r.id = a.route_id
         LEFT JOIN route_stops rs ON rs.id = a.boarding_stop_id
         LEFT JOIN bus_fees bf ON bf.student_id = s.id
         WHERE s.user_id = ?`
      )
      .get(userId) as Record<string, unknown> | undefined;

    const todayAtt = db
      .prepare(
        `SELECT status, scanned_at FROM attendance
         WHERE student_id = (SELECT id FROM students WHERE user_id = ?) AND attendance_date = date('now')`
      )
      .get(userId);

    return JSON.stringify({
      role: 'student',
      campus: 'Rathinam Technical Campus, Coimbatore',
      studentProfile: student || null,
      todayAttendance: todayAtt || { status: 'ABSENT' },
      recentAnnouncements: announcements,
    });
  }

  if (role === 'driver') {
    const driverInfo = db
      .prepare(
        `SELECT u.full_name, d.status as driver_status, b.bus_number, b.current_status, r.route_code, r.route_name
         FROM drivers d
         JOIN users u ON u.id = d.user_id
         LEFT JOIN buses b ON b.driver_id = d.id
         LEFT JOIN routes r ON r.assigned_bus_id = b.id
         WHERE d.user_id = ?`
      )
      .get(userId);

    return JSON.stringify({
      role: 'driver',
      campus: 'Rathinam Technical Campus, Coimbatore',
      driverInfo,
      recentAnnouncements: announcements,
    });
  }

  // Admin: aggregate metrics only
  const metrics = {
    totalStudents: (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c,
    totalBuses: (db.prepare('SELECT COUNT(*) as c FROM buses').get() as { c: number }).c,
    presentToday: (
      db.prepare("SELECT COUNT(*) as c FROM attendance WHERE attendance_date = date('now') AND status = 'PRESENT'").get() as {
        c: number;
      }
    ).c,
    routeOccupancy: db
      .prepare(
        `SELECT r.route_code, r.route_name, COUNT(a.student_id) as students, b.capacity
         FROM routes r
         LEFT JOIN buses b ON b.id = r.assigned_bus_id
         LEFT JOIN student_bus_assignments a ON a.route_id = r.id
         GROUP BY r.id`
      )
      .all(),
    feeSummary: db
      .prepare('SELECT SUM(total_fee) as totalFee, SUM(amount_paid) as collected FROM bus_fees')
      .get(),
  };

  return JSON.stringify({
    role: 'admin',
    campus: 'Rathinam Technical Campus, Coimbatore',
    fleetAnalytics: metrics,
    recentAnnouncements: announcements,
  });
}

aiRouter.post('/chat', async (req: AuthRequest, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message is required' });
    return;
  }

  const provider = getAiProvider();
  if (!provider.configured) {
    res.json({
      configured: false,
      reply:
        'BUSMIND AI Assistant is not configured yet. To enable real AI responses, set GEMINI_API_KEY or OPENAI_API_KEY in server/.env and restart the backend server.',
    });
    return;
  }

  const contextJson = buildScopedContext(req.user!.userId, req.user!.role);
  const systemPrompt = `You are BUSMIND AI, the official transport assistant for Rathinam Technical Campus, Coimbatore.
Answer concisely and accurately using ONLY the authorized user context below. Never invent data or reveal information outside this user's authorized scope.
Authorized Context: ${contextJson}`;

  try {
    if (provider.provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY!;
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\nUser Question: ${parsed.data.message}` }],
              },
            ],
          }),
        }
      );
      const data = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        error?: { message?: string };
      };
      if (!resp.ok) {
        res.status(502).json({ configured: true, error: data.error?.message || 'Gemini API error' });
        return;
      }
      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated.';
      res.json({ configured: true, provider: 'gemini', reply });
      return;
    }

    const openAiKey = process.env.OPENAI_API_KEY!;
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: parsed.data.message },
        ],
      }),
    });
    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    };
    if (!resp.ok) {
      res.status(502).json({ configured: true, error: data.error?.message || 'OpenAI API error' });
      return;
    }
    const reply = data.choices?.[0]?.message?.content || 'No response generated.';
    res.json({ configured: true, provider: 'openai', reply });
  } catch (err) {
    res.status(500).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Failed to reach AI provider',
    });
  }
});
