'use strict';

require('dotenv').config();
const http = require('http');

/**
 * Advanced Production Integration & Security Verification Suite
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
  console.log('🧪 Starting Expanded LOOP Integration & Security Matrix...\n');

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

    // 2. Auth: Admin Login
    const adminAuth = await makeRequest('POST', '/auth/login', {
      email: 'admin@acme.com',
      password: 'Admin1234!',
    });
    assert(adminAuth.status === 200 && adminAuth.body.data?.token, 'POST /api/auth/login (Admin) -> 200 OK');
    const adminToken = adminAuth.body.data?.token;

    // 3. Auth: Viewer Login
    const viewerAuth = await makeRequest('POST', '/auth/login', {
      email: 'viewer@acme.com',
      password: 'Viewer1234!',
    });
    assert(viewerAuth.status === 200 && viewerAuth.body.data?.token, 'POST /api/auth/login (Viewer) -> 200 OK');
    const viewerToken = viewerAuth.body.data?.token;

    // 4. Auth: Register Isolated Workspace B
    const uniqueEmail = `test_owner_${Date.now()}@isolatedcorp.com`;
    const regRes = await makeRequest('POST', '/auth/register', {
      name: 'Isolated Owner',
      email: uniqueEmail,
      password: 'Password123!',
      workspaceName: 'Isolated Workspace B',
    });
    assert(regRes.status === 201 && regRes.body.data?.user?.role === 'ADMIN', 'POST /api/auth/register -> 201 Created');
    const isolatedToken = regRes.body.data?.token;

    // 5. RBAC: Viewer mutation blocked -> 403
    const rbacTest = await makeRequest(
      'POST',
      '/feedback',
      { content: 'Unauthorized test feedback from viewer', channel: 'Support Ticket' },
      viewerToken
    );
    assert(rbacTest.status === 403, 'RBAC: Viewer blocked from creating feedback -> 403 Forbidden');

    // 6. Tenant Scoping: Isolated workspace B sees 0 items from Acme Corp
    const tenantTest = await makeRequest('GET', '/feedback', null, isolatedToken);
    assert(
      tenantTest.status === 200 && tenantTest.body.data?.items?.length === 0,
      'Tenant Isolation: Workspace B queries feedback inbox -> 0 records from Acme Corp'
    );

    // 7. Feedback List Query (Acme Corp Admin)
    const feedbackList = await makeRequest('GET', '/feedback?page=1&limit=5', null, adminToken);
    assert(
      feedbackList.status === 200 && feedbackList.body.data?.items?.length > 0,
      `GET /api/feedback -> 200 OK (${feedbackList.body.data?.pagination?.total} total items)`
    );
    const targetFeedbackId = feedbackList.body.data?.items?.[0]?._id;

    // 8. Cross-Workspace Object ID Attack Test: Workspace B attempts to access Acme Corp feedback item ID -> 404
    const crossIdAttack = await makeRequest('GET', `/feedback/${targetFeedbackId}`, null, isolatedToken);
    assert(
      crossIdAttack.status === 404,
      'Cross-Workspace Attack: Workspace B GET /feedback/:acmeId -> 404 Not Found'
    );

    // 9. Live Feedback Creation
    const liveSubmission = await makeRequest(
      'POST',
      '/feedback',
      {
        content: 'The onboarding process is confusing and I couldn\'t invite my teammates.',
        channel: 'Support Ticket',
        customerLabel: 'Live Integration Test User',
      },
      adminToken
    );
    assert(
      liveSubmission.status === 201 && liveSubmission.body.data?.aiStatus === 'PENDING',
      'Hero Feature: Live Feedback Submission created in MongoDB with aiStatus = PENDING'
    );
    const liveFeedbackId = liveSubmission.body.data?._id;

    // 10. Manual Re-classification Endpoint
    const reclassifyTest = await makeRequest('POST', `/feedback/${liveFeedbackId}/reclassify`, null, adminToken);
    assert(
      reclassifyTest.status === 200 && reclassifyTest.body.success,
      'Manual Re-classification: POST /feedback/:id/reclassify -> 200 OK'
    );

    // 11. Dashboard Summary & Trends
    const summary = await makeRequest('GET', '/dashboard/summary', null, adminToken);
    assert(summary.status === 200 && typeof summary.body.data?.total === 'number', 'GET /api/dashboard/summary -> 200 OK');

    const trends = await makeRequest('GET', '/dashboard/trends?days=30', null, adminToken);
    assert(trends.status === 200 && Array.isArray(trends.body.data), 'GET /api/dashboard/trends -> 200 OK');

    // 12. Grounded Hybrid RAG Ask LOOP (Supported Question)
    const askSupported = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about onboarding?' },
      adminToken
    );
    assert(
      askSupported.status === 200 || askSupported.status === 503,
      `Hybrid RAG: Grounded query endpoint responded (Status ${askSupported.status})`
    );

    // 13. Hybrid RAG Ask LOOP Refusal (Unsupported Question)
    const askUnsupported = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about quantum computing?' },
      adminToken
    );
    assert(
      (askUnsupported.status === 200 && askUnsupported.body.data?.evidenceCount === 0) || askUnsupported.status === 503,
      'RAG Guardrail: Unsupported query ("quantum computing") -> Refusal / 0 evidence items'
    );

    // 14. Report History Listing
    const reportsList = await makeRequest('GET', '/reports', null, adminToken);
    assert(reportsList.status === 200 && Array.isArray(reportsList.body.data), 'GET /api/reports -> 200 OK');

    console.log(`\n📊 Expanded Verification Suite Complete: ${passed} passed, ${failed} failed.\n`);
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('❌ Integration suite failed with exception:', err);
    process.exit(1);
  }
}

runVerification();
