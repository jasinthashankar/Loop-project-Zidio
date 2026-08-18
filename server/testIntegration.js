'use strict';

require('dotenv').config();
const http = require('http');

/**
 * Automated End-to-End Integration & Verification Suite
 * Runs against the active server instance.
 */

const BASE_URL = 'http://localhost:5000/api';

const makeRequest = (method, path, body = null, token = null) => {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE_URL}${path}`);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, body: json });
        } catch (_) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
};

async function runVerification() {
  console.log('🧪 Starting End-to-End LOOP Verification Matrix...\n');

  let passed = 0;
  let failed = 0;

  const assert = (condition, title) => {
    if (condition) {
      console.log(`  ✅ PASS: ${title}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${title}`);
      failed++;
    }
  };

  try {
    // 1. Health Check
    const health = await makeRequest('GET', '/health');
    assert(health.status === 200 && health.body.success, 'GET /api/health -> 200 OK');

    // 2. Auth: Login as Admin
    const adminAuth = await makeRequest('POST', '/auth/login', {
      email: 'admin@acme.com',
      password: 'Admin1234!',
    });
    assert(adminAuth.status === 200 && adminAuth.body.data.token, 'POST /api/auth/login (Admin) -> 200 OK');
    const adminToken = adminAuth.body.data?.token;

    // 3. Auth: Login as Viewer
    const viewerAuth = await makeRequest('POST', '/auth/login', {
      email: 'viewer@acme.com',
      password: 'Viewer1234!',
    });
    assert(viewerAuth.status === 200 && viewerAuth.body.data.token, 'POST /api/auth/login (Viewer) -> 200 OK');
    const viewerToken = viewerAuth.body.data?.token;

    // 4. Auth: Register New Workspace
    const uniqueEmail = `test_owner_${Date.now()}@testcorp.com`;
    const regRes = await makeRequest('POST', '/auth/register', {
      name: 'Test Owner',
      email: uniqueEmail,
      password: 'Password123!',
      workspaceName: 'Isolated Corp',
    });
    assert(regRes.status === 201 && regRes.body.data.user.role === 'ADMIN', 'POST /api/auth/register -> 201 Created');
    const isolatedToken = regRes.body.data?.token;

    // 5. RBAC Enforcement: Viewer attempts POST /api/feedback -> 403
    const rbacTest = await makeRequest(
      'POST',
      '/feedback',
      { content: 'Unauthorized test feedback', channel: 'Support Ticket' },
      viewerToken
    );
    assert(rbacTest.status === 403, 'RBAC: Viewer blocked from creating feedback -> 403 Forbidden');

    // 6. Tenant Isolation Test: User from Isolated Corp queries Acme Corp feedback -> empty
    const tenantTest = await makeRequest('GET', '/feedback', null, isolatedToken);
    assert(
      tenantTest.status === 200 && tenantTest.body.data.items.length === 0,
      'Tenant Isolation: Isolated workspace sees 0 records from Acme Corp -> Workspace Scoped'
    );

    // 7. Feedback List Query (Acme Corp)
    const feedbackList = await makeRequest('GET', '/feedback?page=1&limit=5', null, adminToken);
    assert(
      feedbackList.status === 200 && feedbackList.body.data.items.length > 0,
      `GET /api/feedback -> 200 OK (${feedbackList.body.data.pagination.total} seeded records)`
    );

    // 8. Dashboard Summary
    const summary = await makeRequest('GET', '/dashboard/summary', null, adminToken);
    assert(
      summary.status === 200 && typeof summary.body.data.total === 'number',
      `GET /api/dashboard/summary -> 200 OK (${summary.body.data.total} total items)`
    );

    // 9. Dashboard Volume
    const volume = await makeRequest('GET', '/dashboard/volume?days=30', null, adminToken);
    assert(volume.status === 200 && Array.isArray(volume.body.data), 'GET /api/dashboard/volume -> 200 OK');

    // 10. Dashboard Trends
    const trends = await makeRequest('GET', '/dashboard/trends?days=30', null, adminToken);
    assert(trends.status === 200 && Array.isArray(trends.body.data), 'GET /api/dashboard/trends -> 200 OK');

    // 11. Ask LOOP Grounded Retrieval
    const askRes = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about onboarding?' },
      adminToken
    );
    assert(
      askRes.status === 200 && askRes.body.data.evidenceCount > 0,
      `POST /api/ask -> 200 OK (Retrieved ${askRes.body.data?.evidenceCount || 0} supporting items)`
    );

    // 12. Reports Listing
    const reportsList = await makeRequest('GET', '/reports', null, adminToken);
    assert(reportsList.status === 200 && Array.isArray(reportsList.body.data), 'GET /api/reports -> 200 OK');

    console.log(`\n📊 Verification Matrix Complete: ${passed} passed, ${failed} failed.\n`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('❌ Verification suite failed with exception:', err);
    process.exit(1);
  }
}

runVerification();
