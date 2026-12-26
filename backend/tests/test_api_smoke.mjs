import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_CODE = process.env.ADMIN_PASSCODE || '';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  // 1. Health endpoint
  const health = await req('/health');
  assert.equal(health.status, 200, 'health should return 200');
  assert.equal(health.data.status, 'ok');
  console.log('✓ GET /health OK');

  // 2. Register & login flow
  const email = `smoke_${Date.now()}@example.com`;
  const password = 'StrongPassword123!';
  const reg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username: 'SmokeUser', password, language: 'uz' }),
  });
  assert.equal(reg.status, 201, `register failed: ${JSON.stringify(reg.data)}`);
  const userToken = reg.data.token;
  assert.ok(userToken);
  console.log('✓ POST /api/auth/register OK');

  // 3. Invalid login blocked
  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'WrongPassword!' }),
  });
  assert.equal(badLogin.status, 401);
  console.log('✓ Invalid credentials rejected (401)');

  // 4. Current user check
  const me = await req('/api/auth/me', {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, email);
  console.log('✓ GET /api/auth/me OK');

  // 5. Telegram link code generation
  const tgCode = await req('/api/telegram/link/code', {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(tgCode.status, 200);
  assert.match(tgCode.data.code, /^FM-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  console.log('✓ POST /api/telegram/link/code OK');

  // 6. Unauthorized admin route rejected
  const unauthAdmin = await req('/api/admin/overview');
  assert.equal(unauthAdmin.status, 401);
  console.log('✓ Unauthorized admin access blocked (401)');

  // 7. Admin unlock if ADMIN_PASSCODE provided
  if (ADMIN_CODE) {
    const unlock = await req('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ code: ADMIN_CODE }),
    });
    assert.equal(unlock.status, 200);
    const adminToken = unlock.data.token;
    const overview = await req('/api/admin/overview', {
      headers: { 'X-Admin-Token': adminToken },
    });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.totalUsers >= 1);
    console.log('✓ Admin unlock & real overview stats OK');
  }

  // 8. Logout
  const logout = await req('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(logout.status, 200);
  console.log('✓ POST /api/auth/logout OK');

  console.log('\nAll API smoke tests passed.');
}

run().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
