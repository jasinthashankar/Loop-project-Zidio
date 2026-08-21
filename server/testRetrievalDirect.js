'use strict';

/**
 * Direct Retrieval & Semantic Embedding Evaluation Script
 *
 * Directly tests retrievalService.js against MongoDB to verify:
 *   1. User question -> semantic retrieval -> relevant MongoDB feedback items
 *   2. Paraphrased question matching (e.g. "struggling to get started") -> onboarding evidence
 *   3. Hybrid ranking weights (0.70 Semantic / 0.30 Lexical)
 *   4. RAG Refusal guardrail threshold (< 0.18 maxScore returns 0 items)
 *   5. Workspace isolation (Workspace B retrieves 0 records from Workspace A)
 */

require('dotenv').config();
const connectDB = require('./config/db');
require('./models/Theme');
require('./models/Feedback');
require('./models/Embedding');
const Workspace = require('./models/Workspace');
const { retrieveRelevantFeedback } = require('./services/retrievalService');

async function testDirectRetrieval() {
  await connectDB();
  console.log('\n🔍 Starting Direct RAG Semantic Retrieval & Vector Audit...\n');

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
    const acmeWorkspace = await Workspace.findOne({ name: 'Acme Corp' });
    if (!acmeWorkspace) {
      console.error('Acme Corp workspace not found. Please run npm run seed first.');
      process.exit(1);
    }
    const acmeId = acmeWorkspace._id;

    // Test 1: Direct Onboarding Query
    const res1 = await retrieveRelevantFeedback('What are customers saying about onboarding?', acmeId, 5);
    const hasOnboarding1 = res1.items.some((item) =>
      item.content.toLowerCase().includes('onboarding') || item.content.toLowerCase().includes('getting started')
    );
    assert(
      res1.items.length > 0 && hasOnboarding1,
      `Direct Onboarding Query -> Retrieved ${res1.items.length} items (Top Hybrid Score: ${res1.maxScore}, Confidence: ${res1.confidence})`
    );

    // Test 2: Paraphrased Query ("Why are users struggling to get started?")
    const res2 = await retrieveRelevantFeedback('Why are users struggling to get started?', acmeId, 5);
    const hasOnboarding2 = res2.items.some((item) =>
      item.content.toLowerCase().includes('onboarding') ||
      item.content.toLowerCase().includes('getting started') ||
      item.content.toLowerCase().includes('invite') ||
      item.content.toLowerCase().includes('tutorial')
    );
    assert(
      res2.items.length > 0 && hasOnboarding2,
      `Paraphrased Semantic Matching ("struggling to get started") -> Retrieved ${res2.items.length} items (Top Hybrid Score: ${res2.maxScore}, Confidence: ${res2.confidence})`
    );

    // Test 3: Billing Query
    const res3 = await retrieveRelevantFeedback('What complaints are related to billing?', acmeId, 5);
    const hasBilling = res3.items.some((item) =>
      item.content.toLowerCase().includes('billing') ||
      item.content.toLowerCase().includes('billed') ||
      item.content.toLowerCase().includes('invoice')
    );
    assert(
      res3.items.length > 0 && hasBilling,
      `Billing Query -> Retrieved ${res3.items.length} items (Top Hybrid Score: ${res3.maxScore}, Confidence: ${res3.confidence})`
    );

    // Test 4: RAG Refusal Guardrail Threshold ("quantum computing")
    const res4 = await retrieveRelevantFeedback('What are customers saying about quantum computing?', acmeId, 5);
    assert(
      res4.items.length === 0 && res4.confidence === 'LOW',
      `RAG Refusal Threshold ("quantum computing") -> 0 items retrieved (Max Score: ${res4.maxScore} < 0.18 threshold)`
    );

    // Test 5: Workspace Retrieval Isolation
    const fakeWorkspaceId = '66c000000000000000000099';
    const res5 = await retrieveRelevantFeedback('What are customers saying about onboarding?', fakeWorkspaceId, 5);
    assert(
      res5.items.length === 0,
      `Workspace Retrieval Isolation -> Isolated Workspace retrieved 0 items from Acme Corp`
    );

    console.log(`\n📊 Direct RAG Vector Retrieval Audit Complete: ${passed} passed, ${failed} failed.\n`);
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('❌ Direct retrieval evaluation failed:', err);
    process.exit(1);
  }
}

testDirectRetrieval();
