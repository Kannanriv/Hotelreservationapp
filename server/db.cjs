const { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { buildSeedData } = require('./default-data.cjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'salon.db');
const LEGACY_STORE_FILE = path.join(DATA_DIR, 'store.json');
const DEFAULT_ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'veloura-admin';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const OCCUPIED_STATUSES = new Set(['confirmed', 'checked-in']);
const REVENUE_STATUSES = new Set(['confirmed', 'checked-in', 'completed']);
const VALID_BOOKING_STATUSES = new Set(['confirmed', 'checked-in', 'completed', 'cancelled']);

function toBoolean(value) {
  return Boolean(value);
}

function timeLabelToMinutes(label) {
  const [time, meridiem] = label.split(' ');
  const [hourText, minuteText] = time.split(':');
  let hour = Number(hourText);
  const minute = Number(minuteText);

  if (meridiem === 'PM' && hour !== 12) {
    hour += 12;
  }

  if (meridiem === 'AM' && hour === 12) {
    hour = 0;
  }

  return hour * 60 + minute;
}

function bookingAppointmentTimestamp(booking) {
  const [year, month, day] = String(booking.date).split('-').map(Number);
  const totalMinutes = timeLabelToMinutes(booking.time);
  return new Date(year, month - 1, day, Math.floor(totalMinutes / 60), totalMinutes % 60).getTime();
}

function sortBookings(bookings) {
  return [...bookings].sort((left, right) => {
    if (left.date !== right.date) {
      return right.date.localeCompare(left.date);
    }

    const timeDelta = timeLabelToMinutes(right.time) - timeLabelToMinutes(left.time);
    if (timeDelta !== 0) {
      return timeDelta;
    }

    return right.createdAt.localeCompare(left.createdAt);
  });
}

function generateReference(date) {
  return `VA-${date.replace(/-/g, '')}-${String(Math.floor(100 + Math.random() * 900)).padStart(3, '0')}`;
}

function hashPassword(password, salt, iterations) {
  return pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
}

function createPasswordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  const iterations = 310000;
  return {
    salt,
    iterations,
    passwordHash: hashPassword(password, salt, iterations)
  };
}

function verifyPassword(password, admin) {
  const candidate = Buffer.from(hashPassword(password, admin.salt, admin.iterations), 'hex');
  const expected = Buffer.from(admin.password_hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeBookingStatus(status) {
  return VALID_BOOKING_STATUSES.has(status) ? status : 'confirmed';
}

function loadSeedSource() {
  if (fs.existsSync(LEGACY_STORE_FILE)) {
    try {
      const raw = fs.readFileSync(LEGACY_STORE_FILE, 'utf8');
      return JSON.parse(raw);
    } catch {
      return buildSeedData();
    }
  }

  return buildSeedData();
}

class SalonDatabase {
  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.db = new DatabaseSync(DB_FILE);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.ensureSchema();
    this.seedDatabase();
    this.ensureAdminAccount();
  }

  ensureSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        iterations INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        duration INTEGER NOT NULL,
        price INTEGER NOT NULL,
        blurb TEXT NOT NULL,
        result TEXT NOT NULL,
        default_specialist_id TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS add_ons (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        duration INTEGER NOT NULL,
        price INTEGER NOT NULL,
        description TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS specialists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        focus TEXT NOT NULL,
        shift TEXT NOT NULL,
        experience TEXT NOT NULL,
        is_available INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS specialist_services (
        specialist_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        PRIMARY KEY (specialist_id, service_id),
        FOREIGN KEY (specialist_id) REFERENCES specialists(id) ON DELETE CASCADE,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS time_slots (
        label TEXT PRIMARY KEY,
        note TEXT NOT NULL,
        capacity INTEGER NOT NULL,
        sort_order INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS slot_overrides (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        capacity INTEGER,
        is_blocked INTEGER,
        note TEXT,
        UNIQUE (date, time),
        FOREIGN KEY (time) REFERENCES time_slots(label) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        service_id TEXT NOT NULL,
        specialist_id TEXT NOT NULL,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        guest_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        total_price INTEGER NOT NULL,
        total_duration INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (service_id) REFERENCES services(id),
        FOREIGN KEY (specialist_id) REFERENCES specialists(id),
        FOREIGN KEY (time) REFERENCES time_slots(label)
      );

      CREATE TABLE IF NOT EXISTS booking_add_ons (
        booking_id TEXT NOT NULL,
        add_on_id TEXT NOT NULL,
        PRIMARY KEY (booking_id, add_on_id),
        FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
        FOREIGN KEY (add_on_id) REFERENCES add_ons(id)
      );
    `);
  }

  seedDatabase() {
    const count = this.db.prepare('SELECT COUNT(*) AS count FROM services').get().count;
    if (count > 0) {
      return;
    }

    const seed = loadSeedSource();
    this.withTransaction(() => {
      const insertService = this.db.prepare(`
        INSERT INTO services (id, name, category, duration, price, blurb, result, default_specialist_id, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertAddOn = this.db.prepare(`
        INSERT INTO add_ons (id, name, duration, price, description)
        VALUES (?, ?, ?, ?, ?)
      `);
      const insertSpecialist = this.db.prepare(`
        INSERT INTO specialists (id, name, role, focus, shift, experience, is_available)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insertSpecialistService = this.db.prepare(`
        INSERT INTO specialist_services (specialist_id, service_id)
        VALUES (?, ?)
      `);
      const insertTimeSlot = this.db.prepare(`
        INSERT INTO time_slots (label, note, capacity, sort_order)
        VALUES (?, ?, ?, ?)
      `);
      const insertSlotOverride = this.db.prepare(`
        INSERT INTO slot_overrides (id, date, time, capacity, is_blocked, note)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const service of seed.services || []) {
        insertService.run(
          service.id,
          service.name,
          service.category,
          service.duration,
          service.price,
          service.blurb,
          service.result,
          service.defaultSpecialistId || service.specialistId,
          service.isActive ? 1 : 0
        );
      }

      for (const addOn of seed.addOns || []) {
        insertAddOn.run(addOn.id, addOn.name, addOn.duration, addOn.price, addOn.description);
      }

      for (const specialist of seed.specialists || []) {
        insertSpecialist.run(
          specialist.id,
          specialist.name,
          specialist.role,
          specialist.focus,
          specialist.shift,
          specialist.experience,
          specialist.isAvailable ? 1 : 0
        );

        for (const serviceId of specialist.supportedServiceIds || []) {
          insertSpecialistService.run(specialist.id, serviceId);
        }
      }

      (seed.timeSlots || []).forEach((slot, index) => {
        insertTimeSlot.run(slot.label, slot.note, slot.capacity, index);
      });

      for (const override of seed.slotOverrides || []) {
        insertSlotOverride.run(
          randomUUID(),
          override.date,
          override.time,
          override.capacity ?? null,
          typeof override.isBlocked === 'boolean' ? Number(override.isBlocked) : null,
          override.note ?? null
        );
      }

      for (const booking of seed.bookings || []) {
        this.insertSeedBooking(booking);
      }
    });
  }

  ensureAdminAccount() {
    const existing = this.db
      .prepare('SELECT id, username FROM admins WHERE username = ?')
      .get(DEFAULT_ADMIN_USERNAME);

    const passwordRecord = createPasswordRecord(DEFAULT_ADMIN_PASSWORD);
    if (!existing) {
      this.db
        .prepare(`
          INSERT INTO admins (id, username, password_hash, salt, iterations, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          randomUUID(),
          DEFAULT_ADMIN_USERNAME,
          passwordRecord.passwordHash,
          passwordRecord.salt,
          passwordRecord.iterations,
          new Date().toISOString()
        );
      return;
    }

    if (process.env.ADMIN_PASSWORD) {
      this.db
        .prepare(`
          UPDATE admins
          SET password_hash = ?, salt = ?, iterations = ?
          WHERE id = ?
        `)
        .run(passwordRecord.passwordHash, passwordRecord.salt, passwordRecord.iterations, existing.id);
    }
  }

  getCatalog() {
    return {
      services: this.getServices(),
      addOns: this.getAddOns(),
      specialists: this.getSpecialists()
    };
  }

  getAvailability(date) {
    this.assertDateString(date, 'Availability requires a valid date.');
    const overrides = this.db
      .prepare('SELECT time, capacity, is_blocked, note FROM slot_overrides WHERE date = ?')
      .all(date);
    const overrideMap = new Map(overrides.map((row) => [row.time, row]));
    const bookedCounts = this.db
      .prepare(`
        SELECT time, COUNT(*) AS booked_count
        FROM bookings
        WHERE date = ? AND status IN ('confirmed', 'checked-in')
        GROUP BY time
      `)
      .all(date);
    const bookedMap = new Map(bookedCounts.map((row) => [row.time, row.booked_count]));

    return this.db
      .prepare('SELECT label, note, capacity FROM time_slots ORDER BY sort_order ASC')
      .all()
      .map((slot) => {
        const override = overrideMap.get(slot.label);
        const bookedCount = bookedMap.get(slot.label) || 0;
        const capacity = override && override.capacity !== null ? override.capacity : slot.capacity;
        const isBlocked = override && override.is_blocked !== null ? toBoolean(override.is_blocked) : false;
        const note = override && override.note ? override.note : slot.note;
        const remaining = isBlocked ? 0 : Math.max(capacity - bookedCount, 0);

        return {
          label: slot.label,
          note,
          capacity,
          bookedCount,
          remaining,
          isBlocked,
          isAvailable: !isBlocked && remaining > 0
        };
      });
  }

  createBooking(payload) {
    this.assert(payload && typeof payload === 'object', 'Booking request is required.', 400);

    const booking = {
      serviceId: String(payload.serviceId || '').trim(),
      specialistId: String(payload.specialistId || '').trim(),
      date: String(payload.date || '').trim(),
      time: String(payload.time || '').trim(),
      guestName: String(payload.guestName || '').trim(),
      email: String(payload.email || '').trim(),
      phone: String(payload.phone || '').trim(),
      notes: String(payload.notes || '').trim(),
      addOnIds: Array.isArray(payload.addOnIds) ? payload.addOnIds.map((item) => String(item)) : []
    };

    this.assert(booking.serviceId, 'Service is required.', 400);
    this.assert(booking.specialistId, 'Specialist is required.', 400);
    this.assertDateString(booking.date, 'Date is required.');
    this.assert(booking.time, 'Time is required.', 400);
    this.assert(booking.guestName, 'Guest name is required.', 400);
    this.assert(booking.email, 'Email is required.', 400);
    this.assert(booking.phone, 'Phone is required.', 400);

    const service = this.getServiceById(booking.serviceId);
    this.assert(service, 'Selected service was not found.', 404);
    this.assert(service.isActive, 'Selected service is currently unavailable.', 409);

    const specialist = this.getSpecialistById(booking.specialistId);
    this.assert(specialist, 'Selected specialist was not found.', 404);
    this.assert(specialist.isAvailable, 'Selected specialist is currently unavailable.', 409);
    this.assert(
      specialist.supportedServiceIds.includes(service.id),
      'Selected specialist cannot be booked for this service.',
      409
    );

    const availability = this.getAvailability(booking.date);
    const slot = availability.find((item) => item.label === booking.time);
    this.assert(slot, 'Selected time slot was not found.', 404);
    this.assert(slot.isAvailable, 'Selected time slot is no longer available.', 409);

    const addOns = booking.addOnIds.map((addOnId) => {
      const addOn = this.getAddOnById(addOnId);
      this.assert(addOn, `Add-on "${addOnId}" was not found.`, 404);
      return addOn;
    });

    const bookingId = randomUUID();
    const createdAt = new Date().toISOString();
    const totalPrice = service.price + addOns.reduce((sum, addOn) => sum + addOn.price, 0);
    const totalDuration = service.duration + addOns.reduce((sum, addOn) => sum + addOn.duration, 0);

    this.withTransaction(() => {
      this.db
        .prepare(`
          INSERT INTO bookings (
            id, reference, status, service_id, specialist_id, date, time, guest_name, email, phone, notes,
            total_price, total_duration, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          bookingId,
          generateReference(booking.date),
          'confirmed',
          booking.serviceId,
          booking.specialistId,
          booking.date,
          booking.time,
          booking.guestName,
          booking.email,
          booking.phone,
          booking.notes,
          totalPrice,
          totalDuration,
          createdAt
        );

      const insertAddOn = this.db.prepare(
        'INSERT INTO booking_add_ons (booking_id, add_on_id) VALUES (?, ?)'
      );
      addOns.forEach((addOn) => insertAddOn.run(bookingId, addOn.id));
    });

    return this.getBookingById(bookingId);
  }

  getAdminOverview(date) {
    this.assertDateString(date, 'Overview requires a valid date.');
    return {
      ...this.getCatalog(),
      bookings: this.getBookings(),
      availability: this.getAvailability(date),
      metrics: this.getMetrics(date)
    };
  }

  updateService(serviceId, changes) {
    this.assert(typeof changes.isActive === 'boolean', 'Service update requires isActive.', 400);
    const result = this.db
      .prepare('UPDATE services SET is_active = ? WHERE id = ?')
      .run(Number(changes.isActive), serviceId);
    this.assert(result.changes > 0, 'Service was not found.', 404);
    return this.getServiceById(serviceId);
  }

  updateSpecialist(specialistId, changes) {
    this.assert(typeof changes.isAvailable === 'boolean', 'Specialist update requires isAvailable.', 400);
    const result = this.db
      .prepare('UPDATE specialists SET is_available = ? WHERE id = ?')
      .run(Number(changes.isAvailable), specialistId);
    this.assert(result.changes > 0, 'Specialist was not found.', 404);
    return this.getSpecialistById(specialistId);
  }

  updateBookingStatus(bookingId, status) {
    this.assert(VALID_BOOKING_STATUSES.has(status), 'Invalid booking status.', 400);
    const result = this.db
      .prepare('UPDATE bookings SET status = ? WHERE id = ?')
      .run(status, bookingId);
    this.assert(result.changes > 0, 'Booking was not found.', 404);
    return this.getBookingById(bookingId);
  }

  updateAvailability(payload) {
    const date = String(payload.date || '').trim();
    const time = String(payload.time || '').trim();
    this.assertDateString(date, 'Availability update requires a date.');
    this.assert(time, 'Availability update requires a time.', 400);
    this.assert(this.db.prepare('SELECT 1 FROM time_slots WHERE label = ?').get(time), 'Time slot was not found.', 404);

    const existing = this.db
      .prepare('SELECT id, capacity, is_blocked, note FROM slot_overrides WHERE date = ? AND time = ?')
      .get(date, time);

    const next = {
      capacity: typeof payload.capacity === 'number' ? payload.capacity : existing?.capacity ?? null,
      isBlocked: typeof payload.isBlocked === 'boolean' ? payload.isBlocked : existing?.is_blocked,
      note:
        typeof payload.note === 'string' && payload.note.trim()
          ? payload.note.trim()
          : existing?.note ?? null
    };

    this.assert(next.capacity === null || next.capacity >= 1, 'Capacity must be at least 1.', 400);

    if (!existing) {
      this.db
        .prepare(`
          INSERT INTO slot_overrides (id, date, time, capacity, is_blocked, note)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          randomUUID(),
          date,
          time,
          next.capacity,
          next.isBlocked === null || typeof next.isBlocked === 'undefined' ? null : Number(Boolean(next.isBlocked)),
          next.note
        );
    } else {
      this.db
        .prepare(`
          UPDATE slot_overrides
          SET capacity = ?, is_blocked = ?, note = ?
          WHERE id = ?
        `)
        .run(
          next.capacity,
          next.isBlocked === null || typeof next.isBlocked === 'undefined' ? null : Number(Boolean(next.isBlocked)),
          next.note,
          existing.id
        );
    }

    return this.getAvailability(date).find((slot) => slot.label === time);
  }

  getAdminSession(token) {
    if (!token) {
      return null;
    }

    this.clearExpiredSessions();
    const row = this.db
      .prepare(`
        SELECT sessions.id, sessions.expires_at, admins.id AS admin_id, admins.username
        FROM admin_sessions AS sessions
        JOIN admins ON admins.id = sessions.admin_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?
      `)
      .get(hashToken(token), new Date().toISOString());

    if (!row) {
      return null;
    }

    return {
      authenticated: true,
      adminId: row.admin_id,
      username: row.username,
      expiresAt: row.expires_at
    };
  }

  loginAdmin(username, password) {
    const admin = this.db.prepare('SELECT * FROM admins WHERE username = ?').get(username);
    this.assert(admin && verifyPassword(password, admin), 'Invalid admin credentials.', 401);

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    this.db
      .prepare(`
        INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(randomUUID(), admin.id, hashToken(token), expiresAt, new Date().toISOString());

    return {
      token,
      session: {
        authenticated: true,
        username: admin.username,
        expiresAt
      }
    };
  }

  logoutAdmin(token) {
    if (!token) {
      return;
    }

    this.db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(token));
  }

  clearExpiredSessions() {
    this.db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(new Date().toISOString());
  }

  getMetrics(selectedDate) {
    const bookings = this.getBookings();
    const selectedDateBookings = bookings.filter(
      (booking) => booking.date === selectedDate && REVENUE_STATUSES.has(booking.status)
    );

    return {
      totalBookings: bookings.length,
      upcomingBookings: bookings.filter((booking) => {
        return booking.status !== 'cancelled' && bookingAppointmentTimestamp(booking) >= Date.now();
      }).length,
      selectedDateBookings: selectedDateBookings.length,
      selectedDateRevenue: selectedDateBookings.reduce((sum, booking) => sum + booking.totalPrice, 0),
      activeServices: this.getServices().filter((service) => service.isActive).length,
      availableSpecialists: this.getSpecialists().filter((specialist) => specialist.isAvailable).length
    };
  }

  getServices() {
    return this.db
      .prepare(`
        SELECT id, name, category, duration, price, blurb, result, default_specialist_id, is_active
        FROM services
        ORDER BY category ASC, name ASC
      `)
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        duration: row.duration,
        price: row.price,
        blurb: row.blurb,
        result: row.result,
        defaultSpecialistId: row.default_specialist_id,
        isActive: toBoolean(row.is_active)
      }));
  }

  getServiceById(serviceId) {
    return this.getServices().find((service) => service.id === serviceId) || null;
  }

  getAddOns() {
    return this.db
      .prepare('SELECT id, name, duration, price, description FROM add_ons ORDER BY name ASC')
      .all();
  }

  getAddOnById(addOnId) {
    return this.getAddOns().find((addOn) => addOn.id === addOnId) || null;
  }

  getSpecialists() {
    const rows = this.db
      .prepare(`
        SELECT id, name, role, focus, shift, experience, is_available
        FROM specialists
        ORDER BY name ASC
      `)
      .all();
    const relationRows = this.db
      .prepare('SELECT specialist_id, service_id FROM specialist_services ORDER BY service_id ASC')
      .all();
    const relationMap = new Map();

    relationRows.forEach((row) => {
      const list = relationMap.get(row.specialist_id) || [];
      list.push(row.service_id);
      relationMap.set(row.specialist_id, list);
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      role: row.role,
      focus: row.focus,
      shift: row.shift,
      experience: row.experience,
      isAvailable: toBoolean(row.is_available),
      supportedServiceIds: relationMap.get(row.id) || []
    }));
  }

  getSpecialistById(specialistId) {
    return this.getSpecialists().find((specialist) => specialist.id === specialistId) || null;
  }

  getBookings() {
    const bookingRows = this.db
      .prepare(`
        SELECT
          bookings.id,
          bookings.reference,
          bookings.status,
          bookings.service_id,
          bookings.specialist_id,
          bookings.date,
          bookings.time,
          bookings.guest_name,
          bookings.email,
          bookings.phone,
          bookings.notes,
          bookings.total_price,
          bookings.total_duration,
          bookings.created_at,
          services.name AS service_name,
          specialists.name AS specialist_name
        FROM bookings
        JOIN services ON services.id = bookings.service_id
        JOIN specialists ON specialists.id = bookings.specialist_id
      `)
      .all();
    const addOnRows = this.db
      .prepare(`
        SELECT booking_add_ons.booking_id, add_ons.id AS add_on_id, add_ons.name
        FROM booking_add_ons
        JOIN add_ons ON add_ons.id = booking_add_ons.add_on_id
      `)
      .all();
    const addOnMap = new Map();

    addOnRows.forEach((row) => {
      const bucket = addOnMap.get(row.booking_id) || { ids: [], names: [] };
      bucket.ids.push(row.add_on_id);
      bucket.names.push(row.name);
      addOnMap.set(row.booking_id, bucket);
    });

    return sortBookings(
      bookingRows.map((row) => {
        const addOns = addOnMap.get(row.id) || { ids: [], names: [] };
        return {
          id: row.id,
          reference: row.reference,
          status: row.status,
          serviceId: row.service_id,
          specialistId: row.specialist_id,
          date: row.date,
          time: row.time,
          guestName: row.guest_name,
          email: row.email,
          phone: row.phone,
          notes: row.notes,
          addOnIds: addOns.ids,
          addOnNames: addOns.names,
          totalPrice: row.total_price,
          totalDuration: row.total_duration,
          createdAt: row.created_at,
          serviceName: row.service_name,
          specialistName: row.specialist_name
        };
      })
    );
  }

  getBookingById(bookingId) {
    return this.getBookings().find((booking) => booking.id === bookingId) || null;
  }

  insertSeedBooking(seedBooking) {
    const serviceId = seedBooking.serviceId;
    const specialistId = seedBooking.specialistId;
    const service = this.getServiceById(serviceId);
    const specialist = this.getSpecialistById(specialistId);
    if (!service || !specialist) {
      return;
    }

    const addOnIds = Array.isArray(seedBooking.addOnIds)
      ? seedBooking.addOnIds
      : this.resolveAddOnIdsByName(seedBooking.addOnNames || []);
    const addOns = addOnIds.map((addOnId) => this.getAddOnById(addOnId)).filter(Boolean);
    const totalPrice = seedBooking.totalPrice || service.price + addOns.reduce((sum, addOn) => sum + addOn.price, 0);
    const totalDuration =
      seedBooking.totalDuration || service.duration + addOns.reduce((sum, addOn) => sum + addOn.duration, 0);
    const bookingId = seedBooking.id || randomUUID();

    this.db
      .prepare(`
        INSERT INTO bookings (
          id, reference, status, service_id, specialist_id, date, time, guest_name, email, phone, notes,
          total_price, total_duration, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        bookingId,
        seedBooking.reference || generateReference(seedBooking.date),
        normalizeBookingStatus(seedBooking.status),
        serviceId,
        specialistId,
        seedBooking.date,
        seedBooking.time,
        seedBooking.guestName,
        seedBooking.email,
        seedBooking.phone,
        seedBooking.notes || '',
        totalPrice,
        totalDuration,
        seedBooking.createdAt || new Date().toISOString()
      );

    const insertAddOn = this.db.prepare(
      'INSERT OR IGNORE INTO booking_add_ons (booking_id, add_on_id) VALUES (?, ?)'
    );
    addOnIds.forEach((addOnId) => insertAddOn.run(bookingId, addOnId));
  }

  resolveAddOnIdsByName(names) {
    const byName = new Map(this.getAddOns().map((addOn) => [addOn.name, addOn.id]));
    return names.map((name) => byName.get(name)).filter(Boolean);
  }

  withTransaction(callback) {
    this.db.exec('BEGIN');
    try {
      const result = callback();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  assert(condition, message, statusCode) {
    if (!condition) {
      const error = new Error(message);
      error.statusCode = statusCode;
      throw error;
    }
  }

  assertDateString(value, message) {
    this.assert(/^\d{4}-\d{2}-\d{2}$/.test(value), message, 400);
  }
}

module.exports = {
  DB_FILE,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USERNAME,
  SalonDatabase,
  VALID_BOOKING_STATUSES
};
