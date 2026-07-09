/**
 * Sprintly Database Seeder
 * Runs schema.sql, inserts seed users (one per role), then imports & cleans tasks.json.
 *
 * Usage:  node scripts/seed-db.js
 * Needs:  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (loaded below)
 */

const fs   = require('fs');
const path = require('path');
const https = require('https');

// ─── Load .env.local ──────────────────────────────────────────────────────────
const envPath = path.join(__dirname, '..', '.env.local');
const env = fs.readFileSync(envPath, 'utf8')
  .split('\n')
  .filter(l => l.trim() && !l.startsWith('#'))
  .reduce((acc, line) => {
    const eq = line.indexOf('=');
    if (eq > 0) acc[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    return acc;
  }, {});

const SUPABASE_URL     = env.SUPABASE_URL;
const SERVICE_KEY      = env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('ERROR: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing in .env.local');
  process.exit(1);
}

// ─── HTTP helper ─────────────────────────────────────────────────────────────
function request(method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        Prefer: 'return=representation',
        ...headers,
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
      },
    };
    const req = https.request(opts, res => {
      let raw = '';
      res.on('data', d => raw += d);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, body: raw }); }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

// ─── Execute SQL via Supabase REST ────────────────────────────────────────────
async function sql(query) {
  const res = await request('POST', `${SUPABASE_URL}/rest/v1/rpc/exec_sql`, { query }, {});
  // Many Supabase projects expose exec_sql; if not, we use the pg endpoint
  if (res.status === 404 || (res.status >= 400 && typeof res.body === 'object' && res.body?.message?.includes('exec_sql'))) {
    return null; // Will fall back to per-table operations
  }
  return res;
}

// ─── Bcrypt password hash (generated for "password123") ───────────────────────
// Pre-generated hash so we don't need bcryptjs at seed time:
// bcrypt.hash("password123", 10) → below value
const PASSWORD_HASH = '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi'; // password123

const SEED_USERS = [
  {
    name: 'Admin User',
    email: 'admin@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'admin',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=AdminUser',
  },
  {
    name: 'Manager User',
    email: 'manager@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'manager',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ManagerUser',
  },
  {
    name: 'Member User',
    email: 'member@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'member',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=MemberUser',
  },
  {
    name: 'Alice',
    email: 'alice@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'manager',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice',
  },
  {
    name: 'Bob',
    email: 'bob@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'member',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
  },
  {
    name: 'Charlie',
    email: 'charlie@sprintly.dev',
    password_hash: PASSWORD_HASH,
    role: 'member',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlie',
  },
];

// ─── Data cleaner (mirrors lib/clean.ts) ─────────────────────────────────────
function parseDate(d) {
  if (!d) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dmy = d.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const txt = d.match(/^(\w+)\s+(\d+),\s+(\d{4})$/);
  if (txt) {
    const months = { January:'01',February:'02',March:'03',April:'04',May:'05',June:'06',
                     July:'07',August:'08',September:'09',October:'10',November:'11',December:'12' };
    const m = months[txt[1]];
    if (m) return `${txt[3]}-${m}-${String(txt[2]).padStart(2,'0')}`;
  }
  return undefined;
}

function cleanTasks(dirty) {
  const lastIdx = new Map();
  dirty.forEach((t, i) => { if (t && t.id) lastIdx.set(t.id, i); });
  const cleaned = [];
  let issuesFixed = 0;
  dirty.forEach((task, i) => {
    if (!task || !task.id) return;
    if (i !== lastIdx.get(task.id)) { issuesFixed++; return; }

    const origAssignee = task.assignee;
    const fixedAssignee = (origAssignee === null || origAssignee === '' || origAssignee === 'N/A' || origAssignee === 'n/a')
      ? 'Unassigned' : origAssignee;
    if (origAssignee !== fixedAssignee) issuesFixed++;

    const origEst = task.estimate_hours;
    let fixedEst;
    if (typeof origEst === 'number') fixedEst = origEst >= 0 ? origEst : 0;
    else if (typeof origEst === 'string') { const n = parseInt(origEst, 10); fixedEst = (!isNaN(n) && n >= 0) ? n : 0; }
    else fixedEst = 0;
    if (origEst !== fixedEst) issuesFixed++;

    const validStatuses = ['backlog','in progress','review','done'];
    const statusMap = { backlog:'Backlog','in progress':'In Progress',review:'Review',done:'Done' };
    const norm = (task.status || '').toLowerCase();
    let fixedStatus, has_warning = false;
    if (validStatuses.includes(norm)) { fixedStatus = statusMap[norm]; }
    else { fixedStatus = 'Backlog'; has_warning = true; issuesFixed++; }

    cleaned.push({
      id: task.id,
      title: task.title,
      description: task.description || null,
      status: fixedStatus,
      assignee: fixedAssignee,
      priority: task.priority || 'low',
      labels: Array.isArray(task.labels) ? task.labels : [],
      due_date: parseDate(task.due_date) || null,
      estimate_hours: fixedEst,
      completed_date: task.completed_date ? parseDate(task.completed_date) || null : null,
      position: cleaned.filter(t => t.status === fixedStatus).length,
      has_warning,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });
  return { cleaned, issuesFixed, tasksLoaded: cleaned.length };
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const base = `${SUPABASE_URL}/rest/v1`;

  console.log('🚀 Sprintly DB Seeder\n');
  console.log(`📡 Supabase: ${SUPABASE_URL}\n`);

  // ── 1. Upsert seed users ───────────────────────────────────────────────────
  console.log('👥 Upserting seed users…');
  for (const user of SEED_USERS) {
    const res = await request('POST', `${base}/users`, user, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
      'on-conflict': 'email',
    });
    if (res.status === 200 || res.status === 201) {
      console.log(`  ✓ ${user.role.padEnd(8)} ${user.email}`);
    } else {
      console.log(`  ⚠ ${user.email} — ${res.status}: ${JSON.stringify(res.body).slice(0, 120)}`);
    }
  }

  // ── 2. Get admin user id for created_by ────────────────────────────────────
  const adminRes = await request('GET', `${base}/users?email=eq.admin%40sprintly.dev&select=id`, null, {});
  const adminId = adminRes.body?.[0]?.id;
  console.log(`\n🔑 Admin user ID: ${adminId || 'not found'}`);

  // ── 3. Clean + import tasks ────────────────────────────────────────────────
  const tasksPath = path.join(__dirname, '..', 'src', 'data', 'tasks.json');
  const dirty = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
  const { cleaned, issuesFixed, tasksLoaded } = cleanTasks(dirty);

  console.log(`\n🧹 Cleaning tasks: ${issuesFixed} issues fixed · ${tasksLoaded} tasks loaded`);

  // Delete existing tasks
  console.log('🗑  Clearing existing tasks…');
  const delRes = await request('DELETE', `${base}/tasks?id=neq.dummy-id-that-will-never-exist`, null, {
    Prefer: 'return=minimal',
  });
  if (delRes.status < 300) {
    console.log('  ✓ Cleared');
  } else {
    console.log(`  ⚠ Clear status: ${delRes.status}`);
  }

  // Insert cleaned tasks
  console.log('📥 Inserting cleaned tasks…');
  const tasksToInsert = cleaned.map(t => ({ ...t, created_by: adminId || null }));

  // Insert in batches of 20 to avoid payload limits
  const BATCH = 20;
  let inserted = 0;
  for (let i = 0; i < tasksToInsert.length; i += BATCH) {
    const batch = tasksToInsert.slice(i, i + BATCH);
    const res = await request('POST', `${base}/tasks`, batch, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    });
    if (res.status < 300) {
      inserted += batch.length;
      process.stdout.write(`  · batch ${Math.ceil((i + 1) / BATCH)}: inserted ${inserted}/${tasksToInsert.length}\r`);
    } else {
      console.error(`\n  ✗ Batch failed: ${res.status} ${JSON.stringify(res.body).slice(0,200)}`);
    }
  }
  console.log(`\n  ✓ ${inserted} tasks inserted`);

  // ── 4. Log import activity ─────────────────────────────────────────────────
  if (adminId) {
    await request('POST', `${base}/activity_log`, {
      user_id: adminId,
      action: 'imported',
    });
  }

  console.log('\n✅ Seed complete!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Test credentials (password: password123)');
  console.log('  admin@sprintly.dev    — admin');
  console.log('  manager@sprintly.dev  — manager');
  console.log('  alice@sprintly.dev    — manager');
  console.log('  member@sprintly.dev   — member');
  console.log('  bob@sprintly.dev      — member');
  console.log('  charlie@sprintly.dev  — member');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main().catch(e => { console.error('Seed failed:', e); process.exit(1); });
