// Routes for the admin: developers, projects, milestones, holidays, and attendance.
const express = require('express');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('crypto');
const store = require('../store');
const { httpError } = require('../errors');
const {
  requireText,
  requireEmail,
  requirePassword,
  requireDate,
  requireHours,
  setAttendance,
  publicDeveloper,
  withSchedule,
} = require('../rules');

const router = express.Router();

// ---------- helpers ----------

// Empty value clears the date; otherwise it must be a valid YYYY-MM-DD date
function optionalDate(value) {
  if (value === undefined || value === null || value === '') return null;
  return requireDate(value);
}

function findProject(db, id) {
  const project = db.projects.find((p) => p.id === id);
  if (!project) throw httpError(404, 'Project not found.');
  return project;
}

function findStep(project, stepId) {
  const step = project.subSteps.find((s) => s.id === stepId);
  if (!step) throw httpError(404, 'Milestone not found.');
  return step;
}

// Makes sure every selected developer exists, and removes duplicates
function checkDeveloperIds(db, ids) {
  if (!Array.isArray(ids)) throw httpError(400, 'Assigned developers must be a list.');
  for (const id of ids) {
    if (!db.developers.some((d) => d.id === id)) {
      throw httpError(400, 'One of the selected developers does not exist.');
    }
  }
  return [...new Set(ids)];
}

// ---------- developers ----------

router.get('/developers', (req, res) => {
  res.json({ developers: store.read().developers.map(publicDeveloper) });
});

router.post('/developers', async (req, res, next) => {
  try {
    const name = requireText(req.body?.name, 'Name');
    const email = requireEmail(req.body?.email);
    const password = requirePassword(req.body?.password);
    const passwordHash = await bcrypt.hash(password, 10);

    const created = await store.mutate('Add developer', (db) => {
      if (db.developers.some((d) => d.email === email)) {
        throw httpError(409, 'A developer with this email already exists.');
      }
      const dev = { id: randomUUID(), name, email, passwordHash, active: true, attendance: {} };
      db.developers.push(dev);
      return publicDeveloper(dev);
    });
    res.status(201).json({ developer: created });
  } catch (err) {
    next(err);
  }
});

// Edit name or email, activate or deactivate, or reset the password
router.put('/developers/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = {};
    if (req.body?.name !== undefined) updates.name = requireText(req.body.name, 'Name');
    if (req.body?.email !== undefined) updates.email = requireEmail(req.body.email);
    if (req.body?.active !== undefined) updates.active = Boolean(req.body.active);
    if (req.body?.password) {
      updates.passwordHash = await bcrypt.hash(requirePassword(req.body.password), 10);
    }

    const updated = await store.mutate('Update developer', (db) => {
      const dev = db.developers.find((d) => d.id === id);
      if (!dev) throw httpError(404, 'Developer not found.');
      if (updates.email && db.developers.some((d) => d.email === updates.email && d.id !== id)) {
        throw httpError(409, 'Another developer already uses this email.');
      }
      Object.assign(dev, updates);
      return publicDeveloper(dev);
    });
    res.json({ developer: updated });
  } catch (err) {
    next(err);
  }
});

// Admin marks attendance for any developer
router.post('/developers/:id/attendance', async (req, res, next) => {
  try {
    const { date, status } = req.body || {};
    const devId = req.params.id;
    await store.mutate('Update attendance', (db) => setAttendance(db, devId, date, status));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- projects ----------

// Each project includes its computed milestone start and due dates
router.get('/projects', (req, res) => {
  const db = store.read();
  res.json({ projects: db.projects.map((p) => withSchedule(db, p)) });
});

router.post('/projects', async (req, res, next) => {
  try {
    const name = requireText(req.body?.name, 'Project name', 150);
    const assigned = req.body?.assignedDeveloperIds ?? [];
    const startDate = optionalDate(req.body?.startDate);

    const project = await store.mutate('Add project', (db) => {
      const created = {
        id: randomUUID(),
        name,
        startDate,
        assignedDeveloperIds: checkDeveloperIds(db, assigned),
        subSteps: [],
      };
      db.projects.push(created);
      return created;
    });
    res.status(201).json({ project: withSchedule(store.read(), project) });
  } catch (err) {
    next(err);
  }
});

// Rename a project, change its start date, or change the assigned developers
router.put('/projects/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    await store.mutate('Update project', (db) => {
      const project = findProject(db, id);
      if (req.body?.name !== undefined) {
        project.name = requireText(req.body.name, 'Project name', 150);
      }
      if (req.body?.startDate !== undefined) {
        project.startDate = optionalDate(req.body.startDate);
      }
      if (req.body?.assignedDeveloperIds !== undefined) {
        project.assignedDeveloperIds = checkDeveloperIds(db, req.body.assignedDeveloperIds);
      }
    });
    const db = store.read();
    res.json({ project: withSchedule(db, findProject(db, id)) });
  } catch (err) {
    next(err);
  }
});

router.delete('/projects/:id', async (req, res, next) => {
  try {
    await store.mutate('Delete project', (db) => {
      findProject(db, req.params.id);
      db.projects = db.projects.filter((p) => p.id !== req.params.id);
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- milestones (sub-steps) ----------

router.post('/projects/:id/substeps', async (req, res, next) => {
  try {
    const name = requireText(req.body?.name, 'Milestone name', 150);
    const estimatedHours = requireHours(req.body?.estimatedHours, 'Estimated hours');

    const step = await store.mutate('Add milestone', (db) => {
      const project = findProject(db, req.params.id);
      const created = { id: randomUUID(), name, estimatedHours, actualHours: 0 };
      project.subSteps.push(created);
      return created;
    });
    res.status(201).json({ subStep: step });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:id/substeps/:stepId', async (req, res, next) => {
  try {
    const updated = await store.mutate('Update milestone', (db) => {
      const step = findStep(findProject(db, req.params.id), req.params.stepId);
      if (req.body?.name !== undefined) {
        step.name = requireText(req.body.name, 'Milestone name', 150);
      }
      if (req.body?.estimatedHours !== undefined) {
        step.estimatedHours = requireHours(req.body.estimatedHours, 'Estimated hours');
      }
      return step;
    });
    res.json({ subStep: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/projects/:id/substeps/:stepId', async (req, res, next) => {
  try {
    await store.mutate('Delete milestone', (db) => {
      const project = findProject(db, req.params.id);
      findStep(project, req.params.stepId);
      project.subSteps = project.subSteps.filter((s) => s.id !== req.params.stepId);
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Moves a milestone one place up or down. The order drives the schedule, so dates update.
router.post('/projects/:id/substeps/:stepId/move', async (req, res, next) => {
  try {
    const direction = req.body?.direction;
    if (direction !== 'up' && direction !== 'down') {
      throw httpError(400, 'Direction must be up or down.');
    }
    const { id, stepId } = req.params;

    const current = findProject(store.read(), id);
    const index = current.subSteps.findIndex((s) => s.id === stepId);
    if (index === -1) throw httpError(404, 'Milestone not found.');
    const target = direction === 'up' ? index - 1 : index + 1;

    // Already at the top or bottom: nothing to change
    if (target >= 0 && target < current.subSteps.length) {
      await store.mutate('Reorder milestone', (db) => {
        // Look up the position again inside the save, in case the data changed
        const steps = findProject(db, id).subSteps;
        const at = steps.findIndex((s) => s.id === stepId);
        const to = direction === 'up' ? at - 1 : at + 1;
        if (at === -1) throw httpError(404, 'Milestone not found.');
        if (to < 0 || to >= steps.length) return;
        [steps[at], steps[to]] = [steps[to], steps[at]];
      });
    }

    const db = store.read();
    res.json({ project: withSchedule(db, findProject(db, id)) });
  } catch (err) {
    next(err);
  }
});

// ---------- holiday master ----------

router.get('/holidays', (req, res) => {
  const holidays = store.read().holidays.sort((a, b) => a.date.localeCompare(b.date));
  res.json({ holidays });
});

router.post('/holidays', async (req, res, next) => {
  try {
    const date = requireDate(req.body?.date);
    const name = requireText(req.body?.name, 'Holiday name');

    const holiday = await store.mutate('Add holiday', (db) => {
      if (db.holidays.some((h) => h.date === date)) {
        throw httpError(409, 'A holiday already exists on this date.');
      }
      const created = { id: randomUUID(), date, name };
      db.holidays.push(created);
      return created;
    });
    res.status(201).json({ holiday });
  } catch (err) {
    next(err);
  }
});

router.put('/holidays/:id', async (req, res, next) => {
  try {
    const updated = await store.mutate('Update holiday', (db) => {
      const holiday = db.holidays.find((h) => h.id === req.params.id);
      if (!holiday) throw httpError(404, 'Holiday not found.');

      const date = req.body?.date !== undefined ? requireDate(req.body.date) : holiday.date;
      if (db.holidays.some((h) => h.date === date && h.id !== holiday.id)) {
        throw httpError(409, 'A holiday already exists on this date.');
      }
      holiday.date = date;
      if (req.body?.name !== undefined) holiday.name = requireText(req.body.name, 'Holiday name');
      return holiday;
    });
    res.json({ holiday: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/holidays/:id', async (req, res, next) => {
  try {
    await store.mutate('Delete holiday', (db) => {
      const before = db.holidays.length;
      db.holidays = db.holidays.filter((h) => h.id !== req.params.id);
      if (db.holidays.length === before) throw httpError(404, 'Holiday not found.');
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
