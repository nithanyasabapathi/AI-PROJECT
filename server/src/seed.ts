import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { db } from './db.js';

export function seedDemoDataIfEmpty(): void {
  const userCount = (db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }).count;
  if (userCount > 0) return;

  console.log('Seeding Rathinam Technical Campus demo data...');

  const adminPass = bcrypt.hashSync('Admin@123', 10);
  const driverPass = bcrypt.hashSync('Driver@123', 10);
  const studentPass = bcrypt.hashSync('Student@123', 10);

  const insertUser = db.prepare(
    `INSERT INTO users (id, email, password_hash, role, full_name, phone, avatar_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  // 1. Admin
  const adminUserId = uuidv4();
  const adminId = uuidv4();
  insertUser.run(
    adminUserId,
    'transport.admin@rathinam.in',
    adminPass,
    'admin',
    'Dr. S. Karthikeyan',
    '+91 98422 10001',
    'https://api.dicebear.com/9.x/initials/svg?seed=SK&backgroundColor=0f2042'
  );
  db.prepare(
    `INSERT INTO admins (id, user_id, employee_id, designation, department)
     VALUES (?, ?, ?, ?, ?)`
  ).run(adminId, adminUserId, 'RTC-TR-001', 'Chief Transport Officer', 'Transport & Fleet Operations');

  // 2. Drivers
  const driverSpecs = [
    {
      email: 'driver1@rathinam.in',
      name: 'M. Muruganandam',
      phone: '+91 98422 20101',
      license: 'TN38-20150019283',
      expiry: '2029-08-15',
      exp: 11,
      emergency: '+91 98422 20199',
    },
    {
      email: 'driver2@rathinam.in',
      name: 'K. Selvakumar',
      phone: '+91 98422 20102',
      license: 'TN38-20170044120',
      expiry: '2030-03-20',
      exp: 9,
      emergency: '+91 98422 20299',
    },
    {
      email: 'driver3@rathinam.in',
      name: 'R. Velusamy',
      phone: '+91 98422 20103',
      license: 'TN37-20140088112',
      expiry: '2028-11-10',
      exp: 13,
      emergency: '+91 98422 20399',
    },
    {
      email: 'driver4@rathinam.in',
      name: 'P. Arumugam',
      phone: '+91 98422 20104',
      license: 'TN41-20180031904',
      expiry: '2031-01-25',
      exp: 8,
      emergency: '+91 98422 20499',
    },
  ];

  const driverIds: string[] = [];
  for (const d of driverSpecs) {
    const uId = uuidv4();
    const dId = uuidv4();
    insertUser.run(
      uId,
      d.email,
      driverPass,
      'driver',
      d.name,
      d.phone,
      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(d.name)}&backgroundColor=1f3a6d`
    );
    db.prepare(
      `INSERT INTO drivers (id, user_id, license_number, license_expiry, experience_years, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, 'available')`
    ).run(dId, uId, d.license, d.expiry, d.exp, d.emergency);
    driverIds.push(dId);
  }

  // 3. Buses
  const busSpecs = [
    { number: 'RTC-01', reg: 'TN-38-CQ-4101', cap: 52, model: 'Ashok Leyland Lynx Smart', driverIdx: 0 },
    { number: 'RTC-02', reg: 'TN-38-CQ-4102', cap: 52, model: 'Tata Starbus Ultra AC', driverIdx: 1 },
    { number: 'RTC-03', reg: 'TN-38-CQ-4103', cap: 45, model: 'Eicher Skyline Pro', driverIdx: 2 },
    { number: 'RTC-04', reg: 'TN-38-CQ-4104', cap: 52, model: 'Ashok Leyland Oyster', driverIdx: 3 },
  ];

  const busIds: string[] = [];
  for (const b of busSpecs) {
    const bId = uuidv4();
    db.prepare(
      `INSERT INTO buses (id, bus_number, registration_number, capacity, driver_id, model, is_available, current_status)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'parked')`
    ).run(bId, b.number, b.reg, b.cap, driverIds[b.driverIdx], b.model);
    busIds.push(bId);
  }

  // 4. Routes & Stops (Real Coimbatore coordinates -> Rathinam Technical Campus, Eachanari)
  const routeSpecs = [
    {
      code: 'R-01',
      name: 'Gandhipuram — Eachanari Express',
      origin: 'Gandhipuram Central Bus Stand',
      morning: '07:20',
      evening: '16:45',
      duration: 45,
      distance: 14.5,
      busIdx: 0,
      stops: [
        { name: 'Gandhipuram Bus Stand', pickup: '07:20', drop: '17:30', lat: 11.0168, lng: 76.9558 },
        { name: 'Town Hall', pickup: '07:30', drop: '17:20', lat: 10.9985, lng: 76.9608 },
        { name: 'Ukkadam Bus Terminus', pickup: '07:38', drop: '17:12', lat: 10.9902, lng: 76.9628 },
        { name: 'Sundarapuram', pickup: '07:50', drop: '17:00', lat: 10.9555, lng: 76.9718 },
        { name: 'Rathinam Technical Campus', pickup: '08:05', drop: '16:45', lat: 10.9333, lng: 76.9792 },
      ],
    },
    {
      code: 'R-02',
      name: 'RS Puram — Kuniyamuthur Line',
      origin: 'RS Puram Gandhi Park',
      morning: '07:15',
      evening: '16:45',
      duration: 50,
      distance: 16.2,
      busIdx: 1,
      stops: [
        { name: 'RS Puram Gandhi Park', pickup: '07:15', drop: '17:35', lat: 11.0085, lng: 76.9495 },
        { name: 'Selvapuram', pickup: '07:28', drop: '17:22', lat: 10.9854, lng: 76.9467 },
        { name: 'Kuniyamuthur', pickup: '07:40', drop: '17:10', lat: 10.9631, lng: 76.9522 },
        { name: 'Eachanari Temple', pickup: '07:55', drop: '16:55', lat: 10.9388, lng: 76.9756 },
        { name: 'Rathinam Technical Campus', pickup: '08:05', drop: '16:45', lat: 10.9333, lng: 76.9792 },
      ],
    },
    {
      code: 'R-03',
      name: 'Peelamedu — Singanallur Bypass',
      origin: 'Peelamedu PSG Tech',
      morning: '07:10',
      evening: '16:45',
      duration: 55,
      distance: 19.8,
      busIdx: 2,
      stops: [
        { name: 'Peelamedu', pickup: '07:10', drop: '17:40', lat: 11.0283, lng: 77.0272 },
        { name: 'Hope College', pickup: '07:20', drop: '17:30', lat: 11.0241, lng: 77.0182 },
        { name: 'Singanallur', pickup: '07:33', drop: '17:17', lat: 11.0005, lng: 77.0306 },
        { name: 'Ondipudur', pickup: '07:45', drop: '17:05', lat: 10.9935, lng: 77.0568 },
        { name: 'Rathinam Technical Campus', pickup: '08:05', drop: '16:45', lat: 10.9333, lng: 76.9792 },
      ],
    },
    {
      code: 'R-04',
      name: 'Pollachi — Kinathukadavu Corridor',
      origin: 'Pollachi New Bus Stand',
      morning: '06:55',
      evening: '16:45',
      duration: 65,
      distance: 32.4,
      busIdx: 3,
      stops: [
        { name: 'Pollachi New Bus Stand', pickup: '06:55', drop: '17:50', lat: 10.6589, lng: 77.0082 },
        { name: 'Kinathukadavu', pickup: '07:22', drop: '17:23', lat: 10.8180, lng: 77.0180 },
        { name: 'Othakkalmandapam', pickup: '07:42', drop: '17:03', lat: 10.8841, lng: 76.9935 },
        { name: 'Malumichampatti', pickup: '07:53', drop: '16:52', lat: 10.9094, lng: 76.9882 },
        { name: 'Rathinam Technical Campus', pickup: '08:05', drop: '16:45', lat: 10.9333, lng: 76.9792 },
      ],
    },
  ];

  const routeIds: string[] = [];
  const routeStopMap: Record<number, string[]> = {};

  routeSpecs.forEach((r, idx) => {
    const rId = uuidv4();
    db.prepare(
      `INSERT INTO routes (id, route_code, route_name, origin, destination, morning_departure, evening_departure, estimated_duration_mins, distance_km, assigned_bus_id, is_active)
       VALUES (?, ?, ?, ?, 'Rathinam Technical Campus, Eachanari', ?, ?, ?, ?, ?, 1)`
    ).run(rId, r.code, r.name, r.origin, r.morning, r.evening, r.duration, r.distance, busIds[r.busIdx]);
    routeIds.push(rId);
    routeStopMap[idx] = [];

    r.stops.forEach((s, sIdx) => {
      const sId = uuidv4();
      db.prepare(
        `INSERT INTO route_stops (id, route_id, stop_name, stop_order, pickup_time, drop_time, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(sId, rId, s.name, sIdx + 1, s.pickup, s.drop, s.lat, s.lng);
      routeStopMap[idx].push(sId);
    });
  });

  // 5. Demo Students (12 students across 4 routes)
  const studentSpecs = [
    { reg: '721824104001', name: 'Aarav Krishnan', dept: 'CSE', year: 3, routeIdx: 0, stopIdx: 0, fee: 24000, paid: 24000 },
    { reg: '721824104002', name: 'Divya Dharshini S', dept: 'AI&DS', year: 2, routeIdx: 0, stopIdx: 2, fee: 24000, paid: 14000 },
    { reg: '721824104003', name: 'Harishankar M', dept: 'ECE', year: 4, routeIdx: 0, stopIdx: 3, fee: 24000, paid: 0 },
    { reg: '721824104004', name: 'Kavya Natarajan', dept: 'IT', year: 2, routeIdx: 1, stopIdx: 0, fee: 25000, paid: 25000 },
    { reg: '721824104005', name: 'Pranav Venkatesh', dept: 'CSE', year: 1, routeIdx: 1, stopIdx: 1, fee: 25000, paid: 15000 },
    { reg: '721824104006', name: 'Sneha Rajendran', dept: 'AI&DS', year: 3, routeIdx: 1, stopIdx: 2, fee: 25000, paid: 25000 },
    { reg: '721824104007', name: 'Vigneshwaran K', dept: 'MECH', year: 4, routeIdx: 2, stopIdx: 0, fee: 26000, paid: 26000 },
    { reg: '721824104008', name: 'Nithya Shree P', dept: 'CSE', year: 2, routeIdx: 2, stopIdx: 2, fee: 26000, paid: 10000 },
    { reg: '721824104009', name: 'Sanjay Kumar R', dept: 'ECE', year: 3, routeIdx: 2, stopIdx: 3, fee: 26000, paid: 0 },
    { reg: '721824104010', name: 'Meenakshi Sundaram', dept: 'IT', year: 1, routeIdx: 3, stopIdx: 0, fee: 28000, paid: 28000 },
    { reg: '721824104011', name: 'Rohith Balaji', dept: 'CSE', year: 3, routeIdx: 3, stopIdx: 1, fee: 28000, paid: 20000 },
    { reg: '721824104012', name: 'Ananya Balasubramanian', dept: 'AI&DS', year: 2, routeIdx: 3, stopIdx: 2, fee: 28000, paid: 28000 },
  ];

  const studentUserIds: string[] = [];
  const studentIds: string[] = [];

  studentSpecs.forEach((st, idx) => {
    const uId = uuidv4();
    const sId = uuidv4();
    const email = `${st.reg}@rathinam.in`;
    insertUser.run(
      uId,
      email,
      studentPass,
      'student',
      st.name,
      `+91 98940 ${String(10000 + idx)}`,
      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(st.name)}&backgroundColor=294c8c`
    );
    const cardStatus = st.paid === 0 ? 'pending' : 'active';
    db.prepare(
      `INSERT INTO students (id, user_id, register_number, department, year_of_study, bus_card_number, bus_card_status, bus_card_valid_until, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, '2027-05-31', 1)`
    ).run(sId, uId, st.reg, st.dept, st.year, `RTC-PASS-${2026001 + idx}`, cardStatus);

    db.prepare(
      `INSERT INTO student_bus_assignments (id, student_id, bus_id, route_id, boarding_stop_id, academic_year)
       VALUES (?, ?, ?, ?, ?, '2026-2027')`
    ).run(
      uuidv4(),
      sId,
      busIds[st.routeIdx],
      routeIds[st.routeIdx],
      routeStopMap[st.routeIdx][st.stopIdx]
    );

    const feeId = uuidv4();
    const feeStatus = st.paid >= st.fee ? 'PAID' : st.paid > 0 ? 'PARTIAL' : 'PENDING';
    db.prepare(
      `INSERT INTO bus_fees (id, student_id, academic_year, total_fee, amount_paid, due_date, status)
       VALUES (?, ?, '2026-2027', ?, ?, '2026-12-31', ?)`
    ).run(feeId, sId, st.fee, st.paid, feeStatus);

    if (st.paid > 0) {
      db.prepare(
        `INSERT INTO payments (id, bus_fee_id, student_id, amount, payment_method, transaction_ref, receipt_number, recorded_by, paid_at, notes)
         VALUES (?, ?, ?, ?, 'UPI', ?, ?, ?, datetime('now', '-10 days'), 'Semester transport fee payment')`
      ).run(
        uuidv4(),
        feeId,
        sId,
        st.paid,
        `TXN-RTC-${100000 + idx}`,
        `RCP-2026-${5001 + idx}`,
        adminId
      );
    }

    // Seed 5 days of past historical attendance (not today, so today defaults to ABSENT until QR scan!)
    for (let dayOffset = 1; dayOffset <= 5; dayOffset++) {
      const present = (idx + dayOffset) % 5 !== 0;
      if (present) {
        db.prepare(
          `INSERT INTO attendance (id, student_id, bus_id, route_id, attendance_date, status, scanned_at)
           VALUES (?, ?, ?, ?, date('now', ?), 'PRESENT', datetime('now', ?))`
        ).run(
          uuidv4(),
          sId,
          busIds[st.routeIdx],
          routeIds[st.routeIdx],
          `-${dayOffset} days`,
          `-${dayOffset} days`
        );
      }
    }

    studentUserIds.push(uId);
    studentIds.push(sId);
  });

  // 6. Announcements & Notifications
  const ann1 = uuidv4();
  db.prepare(
    `INSERT INTO announcements (id, title, message, priority, target_type, created_by)
     VALUES (?, 'Morning Boarding QR Verification Mandatory', 'All students must scan the driver-displayed QR code upon boarding. Attendance defaults to ABSENT until verified.', 'high', 'all', ?)`
  ).run(ann1, adminUserId);

  const ann2 = uuidv4();
  db.prepare(
    `INSERT INTO announcements (id, title, message, priority, target_type, target_id, created_by)
     VALUES (?, 'Route R-01 Ukkadam Flyover Advisory', 'Due to Ukkadam flyover maintenance, RTC-01 will depart Gandhipuram 5 minutes earlier at 07:15 AM.', 'normal', 'route', ?, ?)`
  ).run(ann2, routeIds[0], adminUserId);

  for (const uId of studentUserIds) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, title, message, category)
       VALUES (?, ?, 'Welcome to BUSMIND AI', 'Your Rathinam Technical Campus digital bus pass and QR boarding system are active.', 'announcement')`
    ).run(uuidv4(), uId);
  }

  console.log('Demo data seeded successfully.');
}
