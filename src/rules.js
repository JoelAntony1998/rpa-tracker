// Shared validation and business rules.
const { httpError } = require('./errors');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'UTC';

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// Today's date (YYYY-MM-DD) in the app's timezone
function todayString() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE }).format(new Date());
}

function requireText(value, label, max = 100) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, `${label} is required.`);
  const text = value.trim();
  if (text.length > max) throw httpError(400, `${label} must be ${max} characters or fewer.`);
  return text;
}

function requireEmail(value) {
  const email = requireText(value, 'Email', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Email is not valid.');
  return email;
}

function requirePassword(value) {
  if (typeof value !== 'string' || value.length < 8) {
    throw httpError(400, 'Password must be at least 8 characters.');
  }
  return value;
}

function requireDate(value) {
  if (!isValidDate(value)) throw httpError(400, 'Date must be a valid date in YYYY-MM-DD format.');
  return value;
}

// Accepts numbers or numeric strings from forms, between 0 and 1000 hours
function requireHours(value, label = 'Hours') {
  const n = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1000) {
    throw httpError(400, `${label} must be a number between 0 and 1000.`);
  }
  return roundHours(n);
}

function roundHours(n) {
  return Math.round(n * 100) / 100;
}

function isWeekend(dateStr) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

function isHoliday(db, dateStr) {
  return db.holidays.some((h) => h.date === dateStr);
}

function isWorkingDay(db, dateStr) {
  return !isWeekend(dateStr) && !isHoliday(db, dateStr);
}

// Marks one developer's attendance for one working day
function setAttendance(db, developerId, date, status) {
  const dev = db.developers.find((d) => d.id === developerId);
  if (!dev) throw httpError(404, 'Developer not found.');
  if (!dev.active) throw httpError(403, 'This developer is deactivated.');
  requireDate(date);
  if (!['present', 'absent'].includes(status)) throw httpError(400, 'Status must be present or absent.');
  if (date > todayString()) throw httpError(400, 'You cannot mark a future date.');
  if (!isWorkingDay(db, date)) {
    throw httpError(400, 'Weekends and holidays cannot be marked as working days.');
  }
  dev.attendance = dev.attendance || {};
  dev.attendance[date] = status;
}

// Removes the password hash before a developer record is sent to the browser
function publicDeveloper(dev) {
  const { passwordHash, ...rest } = dev;
  return rest;
}

module.exports = {
  isValidDate,
  todayString,
  requireText,
  requireEmail,
  requirePassword,
  requireDate,
  requireHours,
  roundHours,
  setAttendance,
  publicDeveloper,
};
