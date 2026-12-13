import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { initSchema, db } from './db.js';
import { seedDemoDataIfEmpty } from './seed.js';
import { authRouter } from './routes/auth.js';
import { studentRouter } from './routes/student.js';
import { driverRouter } from './routes/driver.js';
import { adminRouter } from './routes/admin.js';
import { aiRouter } from './routes/ai.js';

initSchema();
seedDemoDataIfEmpty();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'BUSMIND AI API',
    campus: 'Rathinam Technical Campus, Coimbatore',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/public/overview', (_req, res) => {
  const totalBuses = (db.prepare('SELECT COUNT(*) as c FROM buses').get() as { c: number }).c;
  const activeRoutes = (db.prepare('SELECT COUNT(*) as c FROM routes WHERE is_active = 1').get() as { c: number }).c;
  const routes = db
    .prepare(
      `SELECT r.id, r.route_code, r.route_name, r.origin, r.destination,
              r.morning_departure, r.evening_departure, r.estimated_duration_mins, r.distance_km,
              b.bus_number
       FROM routes r
       LEFT JOIN buses b ON b.id = r.assigned_bus_id
       WHERE r.is_active = 1
       ORDER BY r.route_code ASC`
    )
    .all() as Record<string, unknown>[];

  const stopsStmt = db.prepare(
    'SELECT id, stop_name, stop_order, pickup_time, latitude, longitude FROM route_stops WHERE route_id = ? ORDER BY stop_order ASC'
  );

  res.json({
    campus: 'Rathinam Technical Campus, Eachanari, Coimbatore, Tamil Nadu',
    totalBuses,
    activeRoutes,
    routes: routes.map((r) => ({ ...r, stops: stopsStmt.all(r.id) })),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/student', studentRouter);
app.use('/api/driver', driverRouter);
app.use('/api/admin', adminRouter);
app.use('/api/ai', aiRouter);

app.listen(PORT, () => {
  console.log(`BUSMIND AI backend listening on http://localhost:${PORT}`);
});
