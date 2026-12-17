// Developer dashboard: attendance, assigned projects, and the required hours update before logout.
let me = null; // { developer, projects, holidays }
const openProjects = new Set(); // remembers which project dropdowns are open across refreshes

// Keep track of dropdowns the developer opens or closes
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

function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function load() {
  me = await api('GET', '/api/developer/me');
  document.getElementById('who').textContent = me.developer.name;

  const dateInput = document.getElementById('attendance-date');
  dateInput.max = localToday();
  if (!dateInput.value) dateInput.value = localToday();

  renderAttendance();
  renderProjects();
}

function renderAttendance() {
  const rows = Object.entries(me.developer.attendance || {})
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 30)
    .map(([date, status]) => `<tr><td>${esc(date)}</td><td>${status === 'present' ? 'Present' : 'Absent'}</td></tr>`)
    .join('');
  document.getElementById('attendance-list').innerHTML = rows
    ? `<table><thead><tr><th>Date</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="empty">No attendance marked yet.</p>';
}

function renderProjects() {
  const root = document.getElementById('projects');
  if (!me.projects.length) {
    root.innerHTML = '<p class="empty">No projects assigned yet.</p>';
    return;
  }
  root.innerHTML = me.projects
    .map((p) => {
      const rows = p.subSteps
        .map(
          (s) => `
          <tr>
            <td>${esc(s.name)}</td>
            <td>${formatHours(s.estimatedHours)}</td>
            <td>${s.workingDays ?? '-'}</td>
            <td>${s.startDate ? esc(s.startDate) : '-'}</td>
            <td>${s.dueDate ? esc(s.dueDate) : '-'}</td>
            <td>${formatHours(s.actualHours)}</td>
            <td>${formatHours(Math.max(0, s.estimatedHours - s.actualHours))}</td>
          </tr>`
        )
        .join('');
      return `
        <details class="project" data-project-id="${esc(p.id)}" ${openProjects.has(p.id) ? 'open' : ''}>
          <summary class="project-summary">
            <strong>${esc(p.name)}</strong>
            <span>Start: ${p.startDate ? esc(p.startDate) : '-'} | Due: ${p.dueDate ? esc(p.dueDate) : '-'}</span>
          </summary>
          <div class="project-body">
          <table>
            <thead><tr><th>Milestone</th><th>Estimated (h)</th><th>Working days</th><th>Start</th><th>Due</th><th>Actual (h)</th><th>Remaining (h)</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="7" class="empty">No milestones yet.</td></tr>'}</tbody>
          </table>
          </div>
        </details>`;
    })
    .join('');
}

// Mark present or absent: the clicked button's value is the status
document.getElementById('attendance-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const date = document.getElementById('attendance-date').value;
  const status = e.submitter.value;
  try {
    await api('POST', '/api/developer/attendance', { date, status });
    showMsg('global-msg', `Marked ${status} for ${date}.`);
    await load();
  } catch (err) {
    showMsg('global-msg', err.message, true);
  }
});

// Logout opens the hours dialog. Logout only completes after hours are saved.
document.getElementById('logout-btn').addEventListener('click', () => {
  const fields = me.projects
    .flatMap((p) =>
      p.subSteps.map(
        (s) => `
        <label class="hours-row">
          <span>${esc(p.name)} - ${esc(s.name)}</span>
          <input type="number" min="0" max="1000" step="0.25" value="${formatHours(s.myHours || 0)}"
                 data-project="${esc(p.id)}" data-step="${esc(s.id)}" />
        </label>`
      )
    )
    .join('');

  document.getElementById('hours-fields').innerHTML =
    fields || '<p class="empty">No milestones are assigned to you. You can still save and log out.</p>';
  document.getElementById('hours-msg').textContent = '';
  document.getElementById('hours-dialog').showModal();
});

document.getElementById('cancel-hours').addEventListener('click', () => {
  document.getElementById('hours-dialog').close();
});

document.getElementById('hours-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const entries = [...document.querySelectorAll('#hours-fields input')].map((input) => ({
    projectId: input.dataset.project,
    subStepId: input.dataset.step,
    hours: input.value || 0,
  }));
  try {
    await api('POST', '/api/developer/hours', { entries });
    await api('POST', '/api/auth/logout');
    location.href = '/';
  } catch (err) {
    showMsg('hours-msg', err.message, true);
  }
});

load().catch((err) => showMsg('global-msg', err.message, true));
