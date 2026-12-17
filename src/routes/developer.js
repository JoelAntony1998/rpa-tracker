// Routes for logged-in developers: their projects, attendance, and hours.
const express = require('express');
const store = require('../store');
const { httpError } = require('../errors');
const {
  setAttendance,
  requireHours,
  setDeveloperHours,
  publicDeveloper,
  withSchedule,
} = require('../rules');

const router = express.Router();

// The developer's own profile, assigned projects, and holidays
router.get('/me', (req, res) => {
  const db = store.read();
  const me = db.developers.find((d) => d.id === req.session.user.id);
  if (!me || !me.active) return res.status(403).json({ error: 'This account is not available.' });

  const projects = db.projects
    .filter((p) => p.assignedDeveloperIds.includes(me.id))
    .map((p) =>
      withSchedule(db, {
        ...p,
        // Send only this developer's own hours. Other developers' entries stay private.
        subSteps: p.subSteps.map(({ hoursByDeveloper, ...step }) => ({
          ...step,
          myHours: hoursByDeveloper?.[me.id] || 0,
        })),
      })
    );
  res.json({ developer: publicDeveloper(me), projects, holidays: db.holidays });
});

// Developer marks their own day as present or absent
router.post('/attendance', async (req, res, next) => {
  try {
    const { date, status } = req.body || {};
    const devId = req.session.user.id;
    await store.mutate(`Update attendance for developer ${devId}`, (db) =>
      setAttendance(db, devId, date, status)
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Saves the hours spent on each milestone during this session. Required before logout.
router.post('/hours', async (req, res, next) => {
  try {
    const entries = req.body?.entries;
    if (!Array.isArray(entries)) throw httpError(400, 'Send your hours as a list of entries.');
    const devId = req.session.user.id;

    await store.mutate(`Update hours for developer ${devId}`, (db) => {
      const me = db.developers.find((d) => d.id === devId);
      if (!me || !me.active) throw httpError(403, 'This account is not available.');

      for (const entry of entries) {
        const hours = requireHours(entry?.hours, 'Hours');

        const project = db.projects.find(
          (p) => p.id === entry.projectId && p.assignedDeveloperIds.includes(devId)
        );
        if (!project) throw httpError(400, 'You can only log hours on projects assigned to you.');

        const step = project.subSteps.find((s) => s.id === entry.subStepId);
        if (!step) throw httpError(400, 'Milestone not found.');

        // Replaces this developer's previous entry for the milestone (no adding up)
        setDeveloperHours(step, devId, hours);
      }
    });

    req.session.hoursSubmitted = true; // now logout is allowed
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
