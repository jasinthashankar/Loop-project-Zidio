'use strict';

require('dotenv').config();
const http = require('http');

/**
 * Enterprise QA Verification Suite
 * Categorizes results into: PASS, FAIL, or DEGRADED / EXTERNAL SERVICE UNAVAILABLE.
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
  console.log('🧪 Starting Enterprise LOOP QA Verification & Security Suite...\n');

  let passed = 0;
  let failed = 0;
  let degraded = 0;

  const assertPass = (title) => {
    console.log(`  ✅ PASS: ${title}`);
    passed++;
  };

  const assertFail = (title, reason) => {
    console.error(`  ❌ FAIL: ${title} (${reason})`);
    failed++;
  };

  const assertDegraded = (title, reason) => {
    console.warn(`  ⚠️  DEGRADED / EXTERNAL SERVICE UNAVAILABLE: ${title} (${reason})`);
    degraded++;
  };

  try {
    // 1. Health Check
    const health = await makeRequest('GET', '/health');
    if (health.status === 200 && health.body.success) {
      assertPass('GET /api/health -> 200 OK');
    } else {
      assertFail('GET /api/health', `Unexpected status ${health.status}`);
    }

    // 2. Auth: Admin Login
    const adminAuth = await makeRequest('POST', '/auth/login', {
      email: 'admin@acme.com',
      password: 'Admin1234!',
    });
    if (adminAuth.status === 200 && adminAuth.body.data?.token) {
      assertPass('POST /api/auth/login (Admin) -> 200 OK');
    } else {
      assertFail('POST /api/auth/login (Admin)', `Status ${adminAuth.status}`);
    }
    const adminToken = adminAuth.body.data?.token;

    // 3. Auth: Viewer Login
    const viewerAuth = await makeRequest('POST', '/auth/login', {
      email: 'viewer@acme.com',
      password: 'Viewer1234!',
    });
    if (viewerAuth.status === 200 && viewerAuth.body.data?.token) {
      assertPass('POST /api/auth/login (Viewer) -> 200 OK');
    } else {
      assertFail('POST /api/auth/login (Viewer)', `Status ${viewerAuth.status}`);
    }
    const viewerToken = viewerAuth.body.data?.token;

    // 4. Auth: Register Isolated Workspace B
    const uniqueEmail = `test_owner_${Date.now()}@isolatedcorp.com`;
    const regRes = await makeRequest('POST', '/auth/register', {
      name: 'Isolated Owner',
      email: uniqueEmail,
      password: 'Password123!',
      workspaceName: 'Isolated Workspace B',
    });
    if (regRes.status === 201 && regRes.body.data?.user?.role === 'ADMIN') {
      assertPass('POST /api/auth/register -> 201 Created');
    } else {
      assertFail('POST /api/auth/register', `Status ${regRes.status}`);
    }
    const isolatedToken = regRes.body.data?.token;

    // 5. RBAC Enforcement: Viewer mutation blocked -> 403
    const rbacTest = await makeRequest(
      'POST',
      '/feedback',
      { content: 'Unauthorized test feedback from viewer', channel: 'Support Ticket' },
      viewerToken
    );
    if (rbacTest.status === 403) {
      assertPass('RBAC: Viewer blocked from creating feedback -> 403 Forbidden');
    } else {
      assertFail('RBAC Enforcement', `Expected 403, got ${rbacTest.status}`);
    }

    // 6. Tenant Scoping: Isolated workspace B sees 0 items from Acme Corp
    const tenantTest = await makeRequest('GET', '/feedback', null, isolatedToken);
    if (tenantTest.status === 200 && tenantTest.body.data?.items?.length === 0) {
      assertPass('Tenant Isolation: Workspace B queries feedback inbox -> 0 records from Acme Corp');
    } else {
      assertFail('Tenant Isolation', `Workspace B retrieved ${tenantTest.body.data?.items?.length} items`);
    }

    // 7. Feedback List Query (Acme Corp Admin)
    const feedbackList = await makeRequest('GET', '/feedback?page=1&limit=5', null, adminToken);
    if (feedbackList.status === 200 && feedbackList.body.data?.items?.length > 0) {
      assertPass(`GET /api/feedback -> 200 OK (${feedbackList.body.data?.pagination?.total} total items)`);
    } else {
      assertFail('GET /api/feedback', `Status ${feedbackList.status}`);
    }
    const targetFeedbackId = feedbackList.body.data?.items?.[0]?._id;

    // 8. Cross-Workspace Object ID Attack Test: Workspace B attempts to access Acme Corp feedback item ID -> 404
    const crossIdAttack = await makeRequest('GET', `/feedback/${targetFeedbackId}`, null, isolatedToken);
    if (crossIdAttack.status === 404) {
      assertPass('Cross-Workspace Attack: Workspace B GET /feedback/:acmeId -> 404 Not Found');
    } else {
      assertFail('Cross-Workspace Attack', `Expected 404, got ${crossIdAttack.status}`);
    }

    // 9. Hero Feature: Live Feedback Submission End-to-End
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
    if (liveSubmission.status === 201 && liveSubmission.body.data?.aiStatus === 'PENDING') {
      assertPass('Hero Feature: Live Feedback Submission created in MongoDB with aiStatus = PENDING');
    } else {
      assertFail('Live Feedback Submission', `Status ${liveSubmission.status}`);
    }
    const liveFeedbackId = liveSubmission.body.data?._id;

    // 10. Manual Re-classification Endpoint
    const reclassifyTest = await makeRequest('POST', `/feedback/${liveFeedbackId}/reclassify`, null, adminToken);
    if (reclassifyTest.status === 200 && reclassifyTest.body.success) {
      assertPass('Manual Re-classification: POST /feedback/:id/reclassify -> 200 OK');
    } else {
      assertFail('Manual Re-classification', `Status ${reclassifyTest.status}`);
    }

    // 11. Dashboard Summary & Trends
    const summary = await makeRequest('GET', '/dashboard/summary', null, adminToken);
    if (summary.status === 200 && typeof summary.body.data?.total === 'number') {
      assertPass('GET /api/dashboard/summary -> 200 OK');
    } else {
      assertFail('GET /api/dashboard/summary', `Status ${summary.status}`);
    }

    const trends = await makeRequest('GET', '/dashboard/trends?days=30', null, adminToken);
    if (trends.status === 200 && Array.isArray(trends.body.data)) {
      assertPass('GET /api/dashboard/trends -> 200 OK');
    } else {
      assertFail('GET /api/dashboard/trends', `Status ${trends.status}`);
    }

    // 12. Ask LOOP Normal Synthesis Path (Supported Question)
    const askSupported = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about onboarding?' },
      adminToken
    );

    if (askSupported.status === 200 && askSupported.body.data?.evidenceCount > 0 && askSupported.body.data?.answer) {
      assertPass(`Hybrid RAG Live Claude: Grounded answer generated with ${askSupported.body.data.evidenceCount} evidence items`);
    } else if (askSupported.status === 503) {
      assertDegraded(
        'Ask LOOP Live Claude Synthesis',
        `Anthropic API Key returned 503 (${askSupported.body.details || askSupported.body.message})`
      );
    } else {
      assertFail('Ask LOOP Normal Path', `Unexpected response status ${askSupported.status}`);
    }

    // 13. Ask LOOP RAG Refusal Guardrail (Unsupported Question)
    const askUnsupported = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about quantum computing?' },
      adminToken
    );

    if (
      askUnsupported.status === 200 &&
      askUnsupported.body.data?.evidenceCount === 0 &&
      askUnsupported.body.data?.answer?.includes("couldn't find enough")
    ) {
      assertPass('RAG Refusal Guardrail: Unsupported query ("quantum computing") -> 200 Refusal & 0 evidence items');
    } else if (askUnsupported.status === 503) {
      assertDegraded('RAG Refusal Guardrail', 'Anthropic API unavailable');
    } else {
      assertFail('RAG Refusal Guardrail', `Unexpected status ${askUnsupported.status}`);
    }

    // 14. Report History Listing
    const reportsList = await makeRequest('GET', '/reports', null, adminToken);
    if (reportsList.status === 200 && Array.isArray(reportsList.body.data)) {
      assertPass('GET /api/reports -> 200 OK');
    } else {
      assertFail('GET /api/reports', `Status ${reportsList.status}`);
    }

    console.log('\n==================================================');
    console.log('📊 FINAL QA VERIFICATION SUMMARY:');
    console.log(`   ✅ PASSED: ${passed}`);
    console.log(`   ❌ FAILED: ${failed}`);
    console.log(`   ⚠️  DEGRADED / EXTERNAL SERVICE UNAVAILABLE: ${degraded}`);
    console.log('==================================================\n');

    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('❌ Integration suite failed with exception:', err);
    process.exit(1);
  }
}

runVerification();
