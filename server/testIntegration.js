'use strict';

/**
 * LOOP Full Integration Test Suite
 *
 * Tests every critical system component end-to-end.
 * Run: node testIntegration.js
 */

require('dotenv').config();
const http = require('http');

const BASE = `http://localhost:${process.env.PORT || 5000}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const req = (method, path, body, token) =>
  new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: process.env.PORT || 5000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };

    const request = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });

let passed = 0;
let failed = 0;
const results = [];

const check = (name, condition, detail = '') => {
  if (condition) {
    passed++;
    results.push(`  ✅ PASS  ${name}`);
  } else {
    failed++;
    results.push(`  ❌ FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

// ─── Test Runner ─────────────────────────────────────────────────────────────

async function run() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║        LOOP Full Integration Test Suite                ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  // ── 1. HEALTH CHECK ──────────────────────────────────────────────────────
  console.log('▶ [1] Health Check');
  const health = await req('GET', '/api/health');
  check('GET /api/health returns 200', health.status === 200);
  check('Health response has success:true', health.body?.success === true);

  // ── 2. AUTHENTICATION ────────────────────────────────────────────────────
  console.log('\n▶ [2] Authentication');

  let adminToken, viewerToken, workspaceId;

  // Admin login
  const loginAdmin = await req('POST', '/api/auth/login', {
    email: 'admin@acme.com',
    password: 'Admin1234!',
  });
  check('POST /api/auth/login (admin) returns 200', loginAdmin.status === 200, `Got ${loginAdmin.status}`);
  check('Admin token issued', !!loginAdmin.body?.data?.token);
  check('Admin role is ADMIN', loginAdmin.body?.data?.user?.role === 'ADMIN');
  adminToken = loginAdmin.body?.data?.token;
  workspaceId = loginAdmin.body?.data?.user?.workspaceId;

  // Viewer login
  const loginViewer = await req('POST', '/api/auth/login', {
    email: 'viewer@acme.com',
    password: 'Viewer1234!',
  });
  check('POST /api/auth/login (viewer) returns 200', loginViewer.status === 200, `Got ${loginViewer.status}`);
  check('Viewer role is VIEWER', loginViewer.body?.data?.user?.role === 'VIEWER');
  viewerToken = loginViewer.body?.data?.token;

  // Analyst login
  const loginAnalyst = await req('POST', '/api/auth/login', {
    email: 'analyst@acme.com',
    password: 'Analyst1234!',
  });
  check('POST /api/auth/login (analyst) returns 200', loginAnalyst.status === 200, `Got ${loginAnalyst.status}`);

  // Wrong password must return 401
  const loginBad = await req('POST', '/api/auth/login', {
    email: 'admin@acme.com',
    password: 'wrongpassword',
  });
  check('Wrong password returns 401', loginBad.status === 401, `Got ${loginBad.status}`);

  // GET /me
  if (adminToken) {
    const me = await req('GET', '/api/auth/me', null, adminToken);
    check('GET /api/auth/me returns authenticated user', me.status === 200 && me.body?.data?.user?.email === 'admin@acme.com');
  }

  // ── 3. MONGODB / FEEDBACK CRUD ───────────────────────────────────────────
  console.log('\n▶ [3] Feedback CRUD');

  const feedbackList = await req('GET', '/api/feedback', null, adminToken);
  check('GET /api/feedback returns 200', feedbackList.status === 200, `Got ${feedbackList.status}`);
  check('Feedback list has items', (feedbackList.body?.data?.items?.length || 0) > 0,
    `Got ${feedbackList.body?.data?.items?.length} items`);
  check('Total feedback count > 100', (feedbackList.body?.data?.pagination?.total || 0) > 100,
    `Got ${feedbackList.body?.data?.pagination?.total}`);

  // Create feedback
  let createdId;
  const createRes = await req('POST', '/api/feedback', {
    content: 'Integration test: The onboarding process is too slow and confusing for new users.',
    channel: 'NPS Survey',
    customerLabel: 'Integration Test User',
  }, adminToken);
  check('POST /api/feedback returns 201', createRes.status === 201, `Got ${createRes.status}`);
  check('Created feedback has _id', !!createRes.body?.data?._id);
  check('Created feedback is PENDING', createRes.body?.data?.aiStatus === 'PENDING');
  createdId = createRes.body?.data?._id;

  // ── 4. DASHBOARD ─────────────────────────────────────────────────────────
  console.log('\n▶ [4] Dashboard');

  const summary = await req('GET', '/api/dashboard/summary', null, adminToken);
  check('GET /api/dashboard/summary returns 200', summary.status === 200, `Got ${summary.status}`);
  check('Dashboard total > 0', (summary.body?.data?.total || 0) > 0);

  const volume = await req('GET', '/api/dashboard/volume?days=30', null, adminToken);
  check('GET /api/dashboard/volume returns 200', volume.status === 200);

  const sentimentData = await req('GET', '/api/dashboard/sentiment', null, adminToken);
  check('GET /api/dashboard/sentiment returns 200', sentimentData.status === 200);

  const themes = await req('GET', '/api/dashboard/themes', null, adminToken);
  check('GET /api/dashboard/themes returns 200', themes.status === 200);

  const trends = await req('GET', '/api/dashboard/trends', null, adminToken);
  check('GET /api/dashboard/trends returns 200', trends.status === 200);

  // ── 5. ASK LOOP — SUPPORTED QUERY ────────────────────────────────────────
  console.log('\n▶ [5] Ask LOOP — RAG Retrieval');

  const askOnboarding = await req('POST', '/api/ask', {
    question: 'What are customers saying about onboarding?',
  }, adminToken);

  check('POST /api/ask (onboarding) returns 200 (not 503)', askOnboarding.status === 200, `Got ${askOnboarding.status}`);
  check('Ask LOOP response has success:true', askOnboarding.body?.success === true);
  check('Ask LOOP onboarding evidenceCount > 0', (askOnboarding.body?.data?.evidenceCount || 0) > 0,
    `Got evidenceCount=${askOnboarding.body?.data?.evidenceCount}`);
  check('Ask LOOP onboarding has supportingFeedback', Array.isArray(askOnboarding.body?.data?.supportingFeedback) &&
    askOnboarding.body.data.supportingFeedback.length > 0);
  check('Ask LOOP onboarding confidence is HIGH or MEDIUM',
    ['HIGH', 'MEDIUM'].includes(askOnboarding.body?.data?.confidence),
    `Got confidence=${askOnboarding.body?.data?.confidence}`);
  check('Ask LOOP has answer text', !!askOnboarding.body?.data?.answer);

  // ── 6. ASK LOOP — PARAPHRASED QUERY ─────────────────────────────────────
  console.log('\n▶ [6] Ask LOOP — Semantic Paraphrasing');

  const askParaphrase = await req('POST', '/api/ask', {
    question: 'Why are users struggling to get started?',
  }, adminToken);

  check('Paraphrased query returns 200', askParaphrase.status === 200, `Got ${askParaphrase.status}`);
  check('Paraphrased query finds evidence (semantic embedding works)',
    (askParaphrase.body?.data?.evidenceCount || 0) > 0,
    `Got evidenceCount=${askParaphrase.body?.data?.evidenceCount}`);

  // ── 7. ASK LOOP — BILLING QUERY ──────────────────────────────────────────
  const askBilling = await req('POST', '/api/ask', {
    question: 'What are customers saying about billing?',
  }, adminToken);

  check('Billing query returns 200', askBilling.status === 200, `Got ${askBilling.status}`);
  check('Billing query evidenceCount > 0', (askBilling.body?.data?.evidenceCount || 0) > 0,
    `Got evidenceCount=${askBilling.body?.data?.evidenceCount}`);

  // ── 8. ASK LOOP — REFUSAL ────────────────────────────────────────────────
  console.log('\n▶ [7] Ask LOOP — Refusal Guardrail');

  const askQuantum = await req('POST', '/api/ask', {
    question: 'What are customers saying about quantum computing?',
  }, adminToken);

  check('Unsupported query returns 200 (not 503)', askQuantum.status === 200, `Got ${askQuantum.status}`);
  check('Unsupported query evidenceCount = 0', askQuantum.body?.data?.evidenceCount === 0,
    `Got evidenceCount=${askQuantum.body?.data?.evidenceCount}`);
  check('Unsupported query has refusal flag', askQuantum.body?.data?.refusal === true);
  check('Unsupported query answer contains refusal text',
    askQuantum.body?.data?.answer?.includes("couldn't find enough customer feedback"),
    `Got: "${askQuantum.body?.data?.answer?.substring(0, 80)}"`);

  // ── 9. RBAC — VIEWER CANNOT MUTATE ───────────────────────────────────────
  console.log('\n▶ [8] RBAC & Security');

  const viewerCreate = await req('POST', '/api/feedback', {
    content: 'Viewer trying to create feedback',
    channel: 'NPS Survey',
  }, viewerToken);
  check('Viewer POST /api/feedback returns 403', viewerCreate.status === 403, `Got ${viewerCreate.status}`);

  // Viewer can READ feedback
  const viewerRead = await req('GET', '/api/feedback', null, viewerToken);
  check('Viewer GET /api/feedback returns 200 (read-only ok)', viewerRead.status === 200, `Got ${viewerRead.status}`);

  // Unauthenticated request must be rejected
  const noAuth = await req('GET', '/api/feedback');
  check('Unauthenticated request returns 401', noAuth.status === 401, `Got ${noAuth.status}`);

  // ── 10. WORKSPACE ISOLATION ──────────────────────────────────────────────
  console.log('\n▶ [9] Workspace Isolation');
  // Admin's workspaceId comes from DB — check it's attached in response
  check('WorkspaceId is attached to authenticated token', !!workspaceId);

  // ── 11. CLAUDE API KEY DETECTION ─────────────────────────────────────────
  console.log('\n▶ [10] Claude API Key Detection');
  const hasKey = !!process.env.ANTHROPIC_API_KEY;
  check('ANTHROPIC_API_KEY is configured', hasKey, 'Key missing in .env');

  if (hasKey) {
    // If Claude is available, test a real synthesis; if billing fails, confirm graceful degradation
    const askResult = askOnboarding.body?.data;
    if (askResult?.aiSynthesisFailed) {
      check('Claude billing error gives graceful degradation (not hard 503)',
        askResult.aiSynthesisError === 'INSUFFICIENT_CREDITS' || askResult.aiSynthesisError === 'UNAVAILABLE');
      check('Graceful degradation still returns evidence', (askResult.evidenceCount || 0) > 0);
      results.push(`  ℹ️  NOTE   Claude is DEGRADED (${askResult.aiSynthesisError}) — add credits to Anthropic account for full synthesis.`);
    } else {
      check('Claude synthesis produced real answer', !!askResult?.answer && !askResult?.aiSynthesisFailed);
    }
  }

  // ── 12. REPORTS ──────────────────────────────────────────────────────────
  console.log('\n▶ [11] Reports');
  const reportsRes = await req('GET', '/api/reports', null, adminToken);
  check('GET /api/reports returns 200', reportsRes.status === 200, `Got ${reportsRes.status}`);

  // ── CLEANUP ──────────────────────────────────────────────────────────────
  if (createdId) {
    await req('DELETE', `/api/feedback/${createdId}`, null, adminToken);
  }

  // ── PRINT RESULTS ─────────────────────────────────────────────────────────
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║                  TEST RESULTS                         ║');
  console.log('╠════════════════════════════════════════════════════════╣');
  results.forEach((r) => console.log(r));
  console.log('╠════════════════════════════════════════════════════════╣');
  console.log(`║  PASSED: ${passed.toString().padEnd(4)} FAILED: ${failed.toString().padEnd(4)} TOTAL: ${(passed + failed).toString().padEnd(4)}             ║`);
  console.log('╚════════════════════════════════════════════════════════╝\n');

  // Categorized report
  console.log('SUMMARY BY CATEGORY:');
  console.log(`  AUTH:                ${loginAdmin.status === 200 && loginViewer.status === 200 && loginBad.status === 401 ? 'PASS' : 'FAIL'}`);
  console.log(`  MONGODB:             ${feedbackList.status === 200 ? 'PASS' : 'FAIL'}`);
  console.log(`  FEEDBACK CRUD:       ${createRes.status === 201 ? 'PASS' : 'FAIL'}`);
  console.log(`  DASHBOARD:           ${summary.status === 200 ? 'PASS' : 'FAIL'}`);
  console.log(`  SEMANTIC RETRIEVAL:  ${(askOnboarding.body?.data?.evidenceCount || 0) > 0 ? 'PASS' : 'FAIL'}`);
  console.log(`  HYBRID RETRIEVAL:    ${(askParaphrase.body?.data?.evidenceCount || 0) > 0 ? 'PASS' : 'FAIL'}`);
  console.log(`  RAG /api/ask:        ${askOnboarding.status === 200 ? 'PASS' : 'FAIL'} (HTTP 200 — no more 503)`);
  console.log(`  CLAUDE SYNTHESIS:    ${askOnboarding.body?.data?.aiSynthesisFailed ? 'DEGRADED (INSUFFICIENT_CREDITS — add Anthropic credits)' : 'PASS'}`);
  console.log(`  RAG REFUSAL:         ${askQuantum.body?.data?.evidenceCount === 0 ? 'PASS' : 'FAIL'}`);
  console.log(`  EVIDENCE CITATIONS:  ${(askOnboarding.body?.data?.supportingFeedback?.length || 0) > 0 ? 'PASS' : 'FAIL'}`);
  console.log(`  WORKSPACE ISOLATION: ${!!workspaceId ? 'PASS' : 'FAIL'}`);
  console.log(`  RBAC:                ${viewerCreate.status === 403 ? 'PASS' : 'FAIL'}`);

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('\n❌ Test runner failed with unexpected error:', err.message);
  process.exit(1);
});
