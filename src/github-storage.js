// Reads and writes the JSON data file in the private GitHub data repository
// using the GitHub REST Contents API.
const API_BASE = 'https://api.github.com';

function getConfig() {
  const owner = process.env.GITHUB_DATA_OWNER;
  const repo = process.env.GITHUB_DATA_REPO;
  const token = process.env.GITHUB_TOKEN;
  const filePath = process.env.GITHUB_DATA_PATH || 'data/db.json';
  if (!owner || !repo || !token) {
    throw new Error('Set GITHUB_DATA_OWNER, GITHUB_DATA_REPO and GITHUB_TOKEN.');
  }
  return { owner, repo, token, filePath };
}

function fileUrl({ owner, repo, filePath }) {
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  return `${API_BASE}/repos/${owner}/${repo}/contents/${encodedPath}`;
}

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'rpa-tracker',
    'Content-Type': 'application/json',
  };
}

// Builds a safe error for the user. GitHub's details are written to the server log only.
async function githubError(res, action) {
  let detail = '';
  try {
    detail = (await res.json()).message || '';
  } catch {
    // ignore parse problems
  }
  console.error(`GitHub ${action} failed: HTTP ${res.status} ${detail}`);
  const err = new Error(`Could not ${action} data in GitHub. Please try again.`);
  err.status = 502;
  err.githubStatus = res.status;
  return err;
}

// Returns { data, sha }, or null if the file does not exist yet.
async function fetchFile() {
  const cfg = getConfig();
  const res = await fetch(fileUrl(cfg), { headers: headers(cfg.token) });
  if (res.status === 404) return null;
  if (!res.ok) throw await githubError(res, 'read');
  const body = await res.json();
  const text = Buffer.from(body.content, 'base64').toString('utf8');
  return { data: JSON.parse(text), sha: body.sha };
}

// Commits the full JSON content. Returns the new file sha.
async function writeFile(data, sha, message) {
  const cfg = getConfig();
  const payload = {
    message,
    content: Buffer.from(JSON.stringify(data, null, 2), 'utf8').toString('base64'),
  };
  // GitHub requires the current sha when the file already exists; a stale sha returns 409
  if (sha) payload.sha = sha;

  const res = await fetch(fileUrl(cfg), {
    method: 'PUT',
    headers: headers(cfg.token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await githubError(res, 'save');
  const body = await res.json();
  return body.content.sha;
}

module.exports = { fetchFile, writeFile };
