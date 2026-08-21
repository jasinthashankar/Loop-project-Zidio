'use strict';

/**
 * Deterministic RAG Evaluation Suite
 *
 * Evaluates semantic retrieval quality, paraphrase matching, hybrid reranking,
 * refusal guardrails, and tenant security.
 */

require('dotenv').config();
const http = require('http');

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

async function runRagEvaluation() {
  console.log('🧪 Starting Deterministic RAG Semantic Evaluation Suite...\n');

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
    console.warn(`  ⚠️  DEGRADED: ${title} (${reason})`);
    degraded++;
  };

  try {
    // Auth: Admin Login
    const adminAuth = await makeRequest('POST', '/auth/login', {
      email: 'admin@acme.com',
      password: 'Admin1234!',
    });
    if (!adminAuth.body.data?.token) {
      console.error('Failed to log in as admin during RAG evaluation.');
      process.exit(1);
    }
    const adminToken = adminAuth.body.data.token;

    // Register Isolated Workspace B
    const uniqueEmail = `rag_eval_owner_${Date.now()}@workspaceB.com`;
    const regRes = await makeRequest('POST', '/auth/register', {
      name: 'Workspace B Owner',
      email: uniqueEmail,
      password: 'Password123!',
      workspaceName: 'Workspace B',
    });
    const workspaceBToken = regRes.body.data?.token;

    // Test 1: Direct Onboarding Query
    const test1 = await makeRequest('POST', '/ask', { question: 'What are customers saying about onboarding?' }, adminToken);
    if (test1.status === 200 && test1.body.data?.evidenceCount > 0) {
      const mentionsOnboarding = test1.body.data.supportingFeedback.some((f) =>
        f.content.toLowerCase().includes('onboarding') || f.content.toLowerCase().includes('getting started')
      );
      if (mentionsOnboarding) {
        assertPass('Test 1: Direct Query ("onboarding") -> Retrieves onboarding feedback evidence');
      } else {
        assertFail('Test 1: Direct Query', 'Retrieved feedback does not match onboarding theme');
      }
    } else if (test1.status === 503) {
      assertDegraded('Test 1: Direct Query', 'Claude API 503 Service Unavailable');
    } else {
      assertFail('Test 1: Direct Query', `Status ${test1.status}`);
    }

    // Test 2: Paraphrased Query ("Why are users struggling to get started?")
    const test2 = await makeRequest('POST', '/ask', { question: 'Why are users struggling to get started?' }, adminToken);
    if (test2.status === 200 && test2.body.data?.evidenceCount > 0) {
      const matchesSemanticIntent = test2.body.data.supportingFeedback.some((f) =>
        f.content.toLowerCase().includes('onboarding') ||
        f.content.toLowerCase().includes('getting started') ||
        f.content.toLowerCase().includes('invite') ||
        f.content.toLowerCase().includes('tutorial')
      );
      if (matchesSemanticIntent) {
        assertPass('Test 2: Paraphrased Query ("struggling to get started") -> Semantic vector match retrieves onboarding evidence');
      } else {
        assertFail('Test 2: Paraphrased Query', 'Semantic retrieval failed to match intent');
      }
    } else if (test2.status === 503) {
      assertDegraded('Test 2: Paraphrased Query', 'Claude API 503 Service Unavailable');
    } else {
      assertFail('Test 2: Paraphrased Query', `Status ${test2.status}`);
    }

    // Test 3: Billing Query
    const test3 = await makeRequest('POST', '/ask', { question: 'What complaints are related to billing?' }, adminToken);
    if (test3.status === 200 && test3.body.data?.evidenceCount > 0) {
      const matchesBilling = test3.body.data.supportingFeedback.some((f) =>
        f.content.toLowerCase().includes('billing') ||
        f.content.toLowerCase().includes('billed') ||
        f.content.toLowerCase().includes('invoice') ||
        f.content.toLowerCase().includes('pricing')
      );
      if (matchesBilling) {
        assertPass('Test 3: Billing Query ("complaints related to billing") -> Retrieves billing evidence');
      } else {
        assertFail('Test 3: Billing Query', 'Retrieved feedback does not match billing');
      }
    } else if (test3.status === 503) {
      assertDegraded('Test 3: Billing Query', 'Claude API 503 Service Unavailable');
    } else {
      assertFail('Test 3: Billing Query', `Status ${test3.status}`);
    }

    // Test 4: Feature Request Query
    const test4 = await makeRequest('POST', '/ask', { question: 'What features are customers requesting?' }, adminToken);
    if (test4.status === 200 && test4.body.data?.evidenceCount > 0) {
      assertPass('Test 4: Feature Request Query -> Retrieves relevant request evidence');
    } else if (test4.status === 503) {
      assertDegraded('Test 4: Feature Request Query', 'Claude API 503 Service Unavailable');
    } else {
      assertFail('Test 4: Feature Request Query', `Status ${test4.status}`);
    }

    // Test 5: Unsupported Query Guardrail ("quantum computing")
    const test5 = await makeRequest('POST', '/ask', { question: 'What are customers saying about quantum computing?' }, adminToken);
    if (
      test5.status === 200 &&
      test5.body.data?.evidenceCount === 0 &&
      test5.body.data?.answer?.includes("couldn't find enough")
    ) {
      assertPass('Test 5: RAG Refusal Guardrail ("quantum computing") -> Refusal response & 0 evidence count');
    } else if (test5.status === 503) {
      assertDegraded('Test 5: RAG Refusal Guardrail', 'Claude API 503 Service Unavailable');
    } else {
      assertFail('Test 5: RAG Refusal Guardrail', `Expected refusal, got ${test5.status}`);
    }

    // Test 6: Cross-Workspace RAG Isolation Attack (Workspace B queries Workspace A feedback)
    const test6 = await makeRequest(
      'POST',
      '/ask',
      { question: 'What are customers saying about onboarding?' },
      workspaceBToken
    );
    if (test6.status === 200 && test6.body.data?.evidenceCount === 0) {
      assertPass('Test 6: Cross-Workspace RAG Attack -> Workspace B retrieves 0 evidence items from Workspace A');
    } else {
      assertFail('Test 6: Cross-Workspace RAG Attack', `Workspace B retrieved ${test6.body.data?.evidenceCount} items from Workspace A`);
    }

    console.log('\n==================================================');
    console.log('📊 RAG EVALUATION SUITE SUMMARY:');
    console.log(`   ✅ PASSED: ${passed}`);
    console.log(`   ❌ FAILED: ${failed}`);
    console.log(`   ⚠️  DEGRADED: ${degraded}`);
    console.log('==================================================\n');

    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('❌ RAG Evaluation suite failed with exception:', err);
    process.exit(1);
  }
}

runRagEvaluation();
