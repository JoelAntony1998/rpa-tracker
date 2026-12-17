// Keeps an in-memory copy of db.json and saves every change to GitHub.
// Saves run one at a time, and a conflicting save is retried with the latest data.
const github = require('./github-storage');
const { httpError } = require('./errors');

const MAX_ATTEMPTS = 3;

let db = null;
let fileSha = null;
let queue = Promise.resolve(); // serializes all writes

function emptyDb() {
  return { developers: [], projects: [], holidays: [] };
}

function normalize(data) {
  return { ...emptyDb(), ...data };
}

// Called once at startup: loads db.json from GitHub, or creates it if missing.
async function init() {
  const existing = await github.fetchFile();
  if (existing) {
    db = normalize(existing.data);
    fileSha = existing.sha;
    console.log('Loaded data from GitHub');
    return;
  }
  db = emptyDb();
  fileSha = await github.writeFile(db, null, 'Create tracker data file');
  console.log('Created empty data file in GitHub');
}

// Returns a copy, so routes cannot change the in-memory data by accident.
function read() {
  return structuredClone(db);
}

// Applies `change` to a copy of the data, then commits it to GitHub.
// `change` can throw an httpError to reject the update; nothing is saved in that case.
function mutate(message, change) {
  const run = queue.then(async () => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const working = structuredClone(db);
      const result = change(working);

      try {
        fileSha = await github.writeFile(working, fileSha, message);
        db = working; // only update memory after GitHub confirms the commit
        return result;
      } catch (err) {
        if (err.githubStatus === 409) {
          // Someone saved first: reload the latest data and apply the change again
          const latest = await github.fetchFile();
          if (!latest) throw httpError(502, 'Data file is missing in GitHub.');
          db = normalize(latest.data);
          fileSha = latest.sha;
          continue;
        }
        if (!err.status) {
          // Network error or other unexpected failure
          console.error(err);
          throw httpError(502, 'Could not save changes to GitHub. Please try again.');
        }
        throw err;
      }
    }
    throw httpError(409, 'Another change was saved at the same time. Please try again.');
  });

  queue = run.catch(() => {}); // keep the queue running after a failure
  return run;
}

module.exports = { init, read, mutate };
