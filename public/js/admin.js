// Admin dashboard: developers, projects, milestones, holidays, and attendance.
let state = { developers: [], projects: [], holidays: [] };
const openProjects = new Set(); // remembers which project dropdowns are open across refreshes

// Keep track of dropdowns the admin opens or closes
document.addEventListener(
  'toggle',
  (e) => {
    const el = e.target;
    if (!el.matches || !el.matches('details[data-project-id]')) return;
    if (el.open) openProjects.add(el.dataset.projectId);
    else openProjects.delete(el.dataset.projectId);
  },
  true
);

const $ = (selector) => document.querySelector(selector);

function sum(list, key) {
  return list.reduce((total, item) => total + Number(item[key] || 0), 0);
}

function notify(text, isError = false) {
  showMsg('global-msg', text, isError);
}

function findStep(projectId, stepId) {
  const project = state.projects.find((p) => p.id === projectId);
  return project?.subSteps.find((s) => s.id === stepId);
}

async function load() {
  const [dev, proj, hol] = await Promise.all([
    api('GET', '/api/admin/developers'),
    api('GET', '/api/admin/projects'),
    api('GET', '/api/admin/holidays'),
  ]);
  state = { developers: dev.developers, projects: proj.projects, holidays: hol.holidays };
  render();
}

function render() {
  renderDeveloperOptions();
  renderDevelopers();
  renderProjects();
  renderHolidays();
}

// Fills every developer dropdown (project assignment and attendance)
function renderDeveloperOptions() {
  const options = state.developers
    .filter((d) => d.active)
    .map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`)
    .join('');
  document.querySelectorAll('[data-developer-select]').forEach((select) => {
    select.innerHTML = options;
  });
}

function renderDevelopers() {
  const root = $('#developers');
  if (!state.developers.length) {
    root.innerHTML = '<p class="empty">No developers yet.</p>';
    return;
  }
  root.innerHTML = `
    <table>
      <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${state.developers
          .map(
            (d) => `
          <tr>
            <td>${esc(d.name)}</td>
            <td>${esc(d.email)}</td>
            <td>${d.active ? 'Active' : 'Inactive'}</td>
            <td class="actions">
              <button type="button" data-action="rename-dev" data-id="${esc(d.id)}">Edit name</button>
              <button type="button" data-action="reset-dev-password" data-id="${esc(d.id)}">Reset password</button>
              <button type="button" data-action="toggle-dev" data-id="${esc(d.id)}">${d.active ? 'Deactivate' : 'Activate'}</button>
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

function projectCard(p) {
  const estimated = sum(p.subSteps, 'estimatedHours');
  const actual = sum(p.subSteps, 'actualHours');
  const dateOrDash = (value) => (value ? esc(value) : '-');
  const devOptions = state.developers
    .map(
      (d) =>
        `<option value="${esc(d.id)}" ${p.assignedDeveloperIds.includes(d.id) ? 'selected' : ''}>${esc(d.name)}</option>`
    )
    .join('');
  const steps = p.subSteps
    .map(
      (s, i, all) => `
      <tr>
        <td>${esc(s.name)}</td>
        <td>${formatHours(s.estimatedHours)}</td>
        <td>${s.workingDays ?? '-'}</td>
        <td>${dateOrDash(s.startDate)}</td>
        <td>${dateOrDash(s.dueDate)}</td>
        <td>${formatHours(s.actualHours)}</td>
        <td class="actions">
          <button type="button" class="secondary" data-action="move-step" data-direction="up" data-project="${esc(p.id)}" data-id="${esc(s.id)}" ${i === 0 ? 'disabled' : ''}>Up</button>
          <button type="button" class="secondary" data-action="move-step" data-direction="down" data-project="${esc(p.id)}" data-id="${esc(s.id)}" ${i === all.length - 1 ? 'disabled' : ''}>Down</button>
          <button type="button" data-action="edit-step" data-project="${esc(p.id)}" data-id="${esc(s.id)}">Edit estimate</button>
          <button type="button" class="danger" data-action="delete-step" data-project="${esc(p.id)}" data-id="${esc(s.id)}">Delete</button>
        </td>
      </tr>`
    )
    .join('');

  return `
    <details class="project" data-project-id="${esc(p.id)}" ${openProjects.has(p.id) ? 'open' : ''}>
      <summary class="project-summary">
        <strong>${esc(p.name)}</strong>
        <span>Estimated: ${formatHours(estimated)} h | Actual: ${formatHours(actual)} h | Start: ${dateOrDash(p.startDate)} | Due: ${dateOrDash(p.dueDate)}</span>
      </summary>
      <div class="project-body">
      <div class="actions">
        <button type="button" class="danger" data-action="delete-project" data-id="${esc(p.id)}">Delete project</button>
      </div>

      <form class="inline-form" data-form="start" data-id="${esc(p.id)}">
        <label>Project start date
          <input type="date" name="startDate" value="${esc(p.startDate || '')}" />
        </label>
        <button type="submit">Save start date</button>
      </form>

      <form class="inline-form" data-form="assign" data-id="${esc(p.id)}">
        <label>Assigned developers
          <select name="assignedDeveloperIds" multiple size="3">${devOptions}</select>
        </label>
        <button type="submit">Save assignment</button>
      </form>

      <table>
        <thead><tr><th>Milestone</th><th>Estimated (h)</th><th>Working days</th><th>Start</th><th>Due</th><th>Actual (h)</th><th></th></tr></thead>
        <tbody>${steps || '<tr><td colspan="4" class="empty">No milestones yet.</td></tr>'}</tbody>
      </table>

      <form class="inline-form" data-form="add-step" data-id="${esc(p.id)}">
        <input name="name" placeholder="Milestone name" required />
        <input name="estimatedHours" type="number" min="0" max="1000" step="0.25" placeholder="Estimated hours" required />
        <button type="submit">Add milestone</button>
      </form>
      </div>
    </details>`;
}

function renderProjects() {
  const root = $('#projects');
  root.innerHTML = state.projects.length
    ? state.projects.map(projectCard).join('')
    : '<p class="empty">No projects yet.</p>';
}

function renderHolidays() {
  const rows = state.holidays
    .map(
      (h) => `
      <tr>
        <td>${esc(h.date)}</td>
        <td>${esc(h.name)}</td>
        <td class="actions">
          <button type="button" data-action="edit-holiday" data-id="${esc(h.id)}">Edit</button>
          <button type="button" class="danger" data-action="delete-holiday" data-id="${esc(h.id)}">Delete</button>
        </td>
      </tr>`
    )
    .join('');
  $('#holidays').innerHTML = rows
    ? `<table><thead><tr><th>Date</th><th>Name</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="empty">No holidays yet.</p>';
}

// ---------- button clicks (event delegation) ----------
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id, project: projectId } = btn.dataset;

  try {
    if (action === 'logout') return logout();

    if (action === 'toggle-dev') {
      const dev = state.developers.find((d) => d.id === id);
      await api('PUT', `/api/admin/developers/${id}`, { active: !dev.active });
    } else if (action === 'rename-dev') {
      const dev = state.developers.find((d) => d.id === id);
      const name = prompt('New name', dev.name);
      if (name === null) return;
      await api('PUT', `/api/admin/developers/${id}`, { name });
    } else if (action === 'reset-dev-password') {
      const password = prompt('New password (8 or more characters)');
      if (!password) return;
      await api('PUT', `/api/admin/developers/${id}`, { password });
    } else if (action === 'delete-project') {
      if (!confirm('Delete this project and all its milestones?')) return;
      await api('DELETE', `/api/admin/projects/${id}`);
    } else if (action === 'move-step') {
      await api('POST', `/api/admin/projects/${projectId}/substeps/${id}/move`, {
        direction: btn.dataset.direction,
      });
    } else if (action === 'edit-step') {
      const step = findStep(projectId, id);
      const hours = prompt('Estimated hours', step.estimatedHours);
      if (hours === null) return;
      await api('PUT', `/api/admin/projects/${projectId}/substeps/${id}`, { estimatedHours: hours });
    } else if (action === 'delete-step') {
      if (!confirm('Delete this milestone? Its recorded hours will be lost.')) return;
      await api('DELETE', `/api/admin/projects/${projectId}/substeps/${id}`);
    } else if (action === 'edit-holiday') {
      const holiday = state.holidays.find((h) => h.id === id);
      const date = prompt('Date (YYYY-MM-DD)', holiday.date);
      if (date === null) return;
      const name = prompt('Holiday name', holiday.name);
      if (name === null) return;
      await api('PUT', `/api/admin/holidays/${id}`, { date, name });
    } else if (action === 'delete-holiday') {
      if (!confirm('Delete this holiday?')) return;
      await api('DELETE', `/api/admin/holidays/${id}`);
    } else {
      return;
    }

    notify('Saved.');
    await load();
  } catch (err) {
    notify(err.message, true);
  }
});

// ---------- form submissions (event delegation) ----------
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const key = form.id || form.dataset.form; // 'assign' or 'add-step' for dynamic forms
  const fd = new FormData(form);

  try {
    if (key === 'developer-form') {
      await api('POST', '/api/admin/developers', {
        name: fd.get('name'),
        email: fd.get('email'),
        password: fd.get('password'),
      });
    } else if (key === 'project-form') {
      await api('POST', '/api/admin/projects', {
        name: fd.get('name'),
        startDate: fd.get('startDate') || null,
        assignedDeveloperIds: fd.getAll('assignedDeveloperIds'),
      });
    } else if (key === 'holiday-form') {
      await api('POST', '/api/admin/holidays', { date: fd.get('date'), name: fd.get('name') });
    } else if (key === 'admin-attendance-form') {
      await api('POST', `/api/admin/developers/${fd.get('developerId')}/attendance`, {
        date: fd.get('date'),
        status: fd.get('status'),
      });
    } else if (key === 'start') {
      await api('PUT', `/api/admin/projects/${form.dataset.id}`, {
        startDate: fd.get('startDate') || null,
      });
    } else if (key === 'assign') {
      await api('PUT', `/api/admin/projects/${form.dataset.id}`, {
        assignedDeveloperIds: fd.getAll('assignedDeveloperIds'),
      });
    } else if (key === 'add-step') {
      await api('POST', `/api/admin/projects/${form.dataset.id}/substeps`, {
        name: fd.get('name'),
        estimatedHours: fd.get('estimatedHours'),
      });
    } else {
      return;
    }

    form.reset();
    notify('Saved.');
    await load();
  } catch (err) {
    notify(err.message, true);
  }
});

load().catch((err) => notify(err.message, true));
