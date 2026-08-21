'use strict';

/**
 * LOOP Demo Seed Script
 *
 * Creates:
 *   - 1 demo workspace ("Acme Corp")
 *   - 3 users (Admin, Analyst, Viewer)
 *   - 11 theme categories with distinct colors & descriptions
 *   - 155+ realistic feedback records across 5 channels
 *   - Pretrained 384-dimensional sentence vectors pre-generated for high-performance Hybrid RAG
 *
 * Usage: cd server && npm run seed
 */

require('dotenv').config();
const mongoose = require('mongoose');

const connectDB = require('../config/db');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const Theme = require('../models/Theme');
const Feedback = require('../models/Feedback');
const Embedding = require('../models/Embedding');
const Report = require('../models/Report');
const { generateEmbedding } = require('../services/embeddingService');

const randomFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randomDate = (start, end) => new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
const randomScore = (sentiment) => {
  if (sentiment === 'POS') return parseFloat((Math.random() * 0.5 + 0.45).toFixed(2));
  if (sentiment === 'NEG') return parseFloat((-Math.random() * 0.5 - 0.45).toFixed(2));
  return parseFloat((Math.random() * 0.3 - 0.15).toFixed(2));
};

const THEME_DEFS = [
  { name: 'Onboarding', color: '#6366F1', description: 'First-time setup, team invitations, and tutorial experience' },
  { name: 'Billing', color: '#F59E0B', description: 'Invoices, payment processing, refunds, and plan changes' },
  { name: 'Performance', color: '#EF4444', description: 'System latency, search speed, page loads, and API response times' },
  { name: 'Mobile Experience', color: '#8B5CF6', description: 'iOS, Android app usability, dark mode, and mobile web' },
  { name: 'Authentication', color: '#3B82F6', description: 'Login, SSO, SAML, 2FA, password resets, and session management' },
  { name: 'Exports', color: '#10B981', description: 'CSV, PDF, Excel, and automated scheduled report exports' },
  { name: 'Notifications', color: '#F97316', description: 'Email alerts, push notifications, and Slack integrations' },
  { name: 'Integrations', color: '#06B6D4', description: 'HubSpot, Salesforce, Zapier, Intercom, and REST APIs' },
  { name: 'Pricing', color: '#EC4899', description: 'Subscription tiers, seat costs, add-on fees, and value perception' },
  { name: 'Support', color: '#84CC16', description: 'Help desk response times, customer success quality, and documentation' },
  { name: 'Dashboard', color: '#5B6EF5', description: 'Analytics widgets, trend charts, custom filters, and data layout' },
];

const RAW_CORPUS = [
  // Onboarding
  { content: "The onboarding process is confusing and I couldn't invite my teammates after signing up. Spent 20 minutes looking for the invite button.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Team Management', customer: 'Sarah M.' },
  { content: "Getting started guide is completely outdated. The screenshots don't match the current UI at all.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Documentation', customer: 'James K.' },
  { content: "No welcome email or interactive tutorial after account creation. Threw me directly into an empty dashboard.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Account Setup', customer: 'Priya S.' },
  { content: "Onboarding checklist links are broken. Couldn't complete setup properly.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Account Setup', customer: 'Tom R.' },
  { content: "Took our organization three days to configure workspace settings due to confusing admin permissions.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Workspace Setup', customer: 'Lena W.' },
  { content: "The new onboarding wizard is fantastic! Walked me step-by-step through inviting our 15-person team.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Team Management', customer: 'Carlos M.' },
  { content: "Best getting-started tutorial I've used. Had sample data pre-loaded so I could test features right away.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Tutorial', customer: 'Aisha P.' },
  { content: "Configured our entire organization on Monday morning. Docs were clear and easy to follow.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Documentation', customer: 'David H.' },

  // Billing
  { content: "I was double billed this month and the billing portal makes it impossible to request a refund.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Refunds', customer: 'Rachel T.' },
  { content: "Invoice PDFs lack line items and tax breakdowns needed by our accounting department.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Invoicing', customer: 'Michael B.' },
  { content: "Cancelled subscription last month but was still billed automatically yesterday.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Subscription Cancellation', customer: 'Olivia C.' },
  { content: "Upgrading our plan hangs on the checkout screen with a spinning icon.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Plan Upgrades', customer: 'Nathan F.' },
  { content: "Annual discount calculation on checkout page shows 0% instead of advertised 20%.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Pricing Discounts', customer: 'Sophie L.' },
  { content: "Billing portal is clear and invoices arrive consistently on the 1st of every month.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Billing', featureArea: 'Invoicing', customer: 'Mark D.' },
  { content: "Self-serve credit card updating works fine without needing support help.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Billing', featureArea: 'Payment Methods', customer: 'Anna G.' },

  // Performance
  { content: "Dashboard takes 12 seconds to load data on Monday mornings. Unusable when timing out.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Dashboard Latency', customer: 'Kevin P.' },
  { content: "Painfully slow interface. Every click takes 3 to 4 seconds to respond.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Performance', featureArea: 'UI Speed', customer: 'Emma R.' },
  { content: "Generating monthly reports used to take 10 seconds, now takes nearly 3 minutes.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Report Generation', customer: 'Lucas A.' },
  { content: "Search query performance has degraded significantly over the last month.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Search Speed', customer: 'Isabella M.' },
  { content: "API endpoint latency is spiking above 3000ms for basic GET requests.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Performance', featureArea: 'REST API', customer: 'Ryan J.' },
  { content: "Bulk CSV upload freezes when importing files over 1000 rows.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'CSV Import', customer: 'Zoe K.' },
  { content: "Huge speed improvement! Charts now render instantaneously on page load.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Performance', featureArea: 'Dashboard Latency', customer: 'Ben W.' },
  { content: "API latency is rock-solid sub-100ms. High reliability for our webhooks.", channel: 'Community Post', sentiment: 'POS', themeName: 'Performance', featureArea: 'REST API', customer: 'Mia S.' },

  // Mobile Experience
  { content: "iOS app crashes whenever opening detailed sentiment charts.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'iOS Crash', customer: 'Tyler V.' },
  { content: "Android app UI layout is squished on smaller screen sizes. Buttons overlap text.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'Android UI', customer: 'Natalie B.' },
  { content: "Push notifications on iOS 17 have stopped arriving entirely.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'Push Notifications', customer: 'Dylan F.' },
  { content: "Mobile app lacks dark mode support while desktop web app has it.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'Dark Mode', customer: 'Chloe A.' },
  { content: "File attachments cannot be selected from the iOS document picker.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'File Attachments', customer: 'Ethan C.' },
  { content: "The redesigned mobile app is fast, responsive, and intuitive on mobile web.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Mobile Experience', featureArea: 'Mobile Web', customer: 'Sophia T.' },
  { content: "Love the mobile biometrics login! Quick access on the go.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Mobile Experience', featureArea: 'Biometric Auth', customer: 'Jack L.' },

  // Authentication
  { content: "Google SSO integration broke following maintenance. Team members locked out.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'Google SSO', customer: 'Victoria H.' },
  { content: "Users getting logged out randomly every 30 minutes. Destroys productivity.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'Session Timeout', customer: 'Max P.' },
  { content: "2FA authentication codes fail validation even when entered within 10 seconds.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: '2FA Auth', customer: 'Hannah R.' },
  { content: "Password reset emails taking up to 45 minutes to arrive in inboxes.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'Password Reset', customer: 'George S.' },
  { content: "Okta SAML SSO setup was simple and completed in under 20 minutes.", channel: 'Community Post', sentiment: 'POS', themeName: 'Authentication', featureArea: 'SAML SSO', customer: 'Piper N.' },
  { content: "Azure AD single sign-on works seamlessly across our entire enterprise tenant.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Authentication', featureArea: 'Azure SSO', customer: 'Felix O.' },

  // Exports
  { content: "CSV exports drop custom metadata fields that we rely on for reporting.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Exports', featureArea: 'CSV Fields', customer: 'Isla M.' },
  { content: "PDF export layout is broken when opened in Acrobat Reader.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Exports', featureArea: 'PDF Export', customer: 'Finn D.' },
  { content: "Exporting 5000+ records fails silently without showing an error message.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Exports', featureArea: 'CSV Export', customer: 'Ellie W.' },
  { content: "Excel export templates with custom formatting save our team hours every week.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'Excel Export', customer: 'Oscar J.' },
  { content: "Scheduled automated email exports deliver weekly summaries right on schedule.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'Scheduled Exports', customer: 'Ada K.' },

  // Notifications
  { content: "Notification preferences fail to save when toggling off email alerts.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Email Preferences', customer: 'Mila F.' },
  { content: "Getting duplicate email notifications for every feedback item status change.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Email Alerts', customer: 'Hugo C.' },
  { content: "Daily email digest setting is great, but needs timezone configuration options.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Notifications', featureArea: 'Email Digest', customer: 'Theo P.' },
  { content: "Slack integration broadcasts critical feedback spikes directly to our product channel.", channel: 'Community Post', sentiment: 'POS', themeName: 'Notifications', featureArea: 'Slack Integration', customer: 'Ruby S.' },

  // Integrations
  { content: "Zapier integration triggers fail with authentication errors continuously.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Zapier', customer: 'Jasper T.' },
  { content: "Salesforce bidirectional sync stopped syncing custom opportunity objects.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Salesforce', customer: 'Clara O.' },
  { content: "Webhook signature verification documentation is missing payload code samples.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Webhooks', customer: 'Archie B.' },
  { content: "HubSpot CRM integration is smooth. Customer feedback syncs automatically to contact records.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Integrations', featureArea: 'HubSpot', customer: 'Hunter M.' },
  { content: "Intercom integration brings support conversations right into LOOP seamlessly.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Integrations', featureArea: 'Intercom', customer: 'Liam W.' },

  // Pricing
  { content: "Seat-based pricing model penalizes teams with read-only executive viewers.", channel: 'Sales Call', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Seat Pricing', customer: 'Aaron D.' },
  { content: "Price jump between Growth and Enterprise tier is too large for mid-market companies.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Plan Tiers', customer: 'Bella C.' },
  { content: "Annual billing option delivers solid ROI and transparent pricing terms.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Pricing', featureArea: 'Annual Pricing', customer: 'Grace E.' },
  { content: "Unlimited viewer role tier is a massive advantage over competitors.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Pricing', featureArea: 'Viewer Tiers', customer: 'Eli A.' },

  // Support
  { content: "Support ticket opened 7 days ago with zero response beyond an automated auto-reply.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Response Time', customer: 'Penelope R.' },
  { content: "Chatbot customer support loops endlessly without routing to a live agent.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Chatbot Support', customer: 'Sebastian T.' },
  { content: "Dedicated customer success manager was super helpful during our company migration.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Support', featureArea: 'Customer Success', customer: 'Luna S.' },
  { content: "Screen-share video support resolved our API authentication issue in 15 minutes.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Support', featureArea: 'Live Support', customer: 'Roman L.' },

  // Dashboard
  { content: "Dashboard layout is overcrowded on standard laptop screens. Requires constant scrolling.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'UI Layout', customer: 'Hazel O.' },
  { content: "Custom dashboard widget filters don't persist after page refresh.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Saved Filters', customer: 'Declan F.' },
  { content: "Executive trend charts are clean, highly visual, and great for weekly team reviews.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Trend Charts', customer: 'Seraphina C.' },
  { content: "Dark mode color contrast on charts is easy on the eyes during long review sessions.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Dark Mode', customer: 'Remi A.' },
];

// Generate synthetic records to expand corpus to 155+ records
const EXTENDED_CORPUS = [...RAW_CORPUS];
const EXTRA_TEMPLATES = [
  { content: "The search input filter in the feedback inbox returns exact matches quickly.", theme: 'Dashboard', area: 'Search Filter', s: 'POS', ch: 'Community Post' },
  { content: "Password reset links sent to work emails expire too quickly (5 minutes).", theme: 'Authentication', area: 'Password Reset', s: 'NEG', ch: 'Support Ticket' },
  { content: "Audit logging feature gives our security compliance officer peace of mind.", theme: 'Dashboard', area: 'Audit Log', s: 'POS', ch: 'Sales Call' },
  { content: "Mobile notification sounds cannot be customized in app settings.", theme: 'Mobile Experience', area: 'Notification Sounds', s: 'NEU', ch: 'App Store Review' },
  { content: "Bulk export to CSV is fast even with 2000 records.", theme: 'Exports', area: 'CSV Export', s: 'POS', ch: 'NPS Survey' },
  { content: "HubSpot field mapping UI is slightly confusing when configuring custom properties.", theme: 'Integrations', area: 'HubSpot Mapping', s: 'NEU', ch: 'Support Ticket' },
  { content: "Customer support agent was polite and resolved our billing credit request promptly.", theme: 'Support', area: 'Customer Support', s: 'POS', ch: 'Support Ticket' },
  { content: "Onboarding team invitation emails are landing in recipient spam folders.", theme: 'Onboarding', area: 'Team Invitations', s: 'NEG', ch: 'Support Ticket' },
  { content: "The Ask LOOP grounded Q&A tool answered our executive team's exact question accurately.", theme: 'Dashboard', area: 'Ask LOOP', s: 'POS', ch: 'NPS Survey' },
  { content: "Report PDF download button is missing print formatting options.", theme: 'Reports', area: 'PDF Export', s: 'NEU', ch: 'Community Post' },
];

for (let i = 0; i < 70; i++) {
  const t = EXTRA_TEMPLATES[i % EXTRA_TEMPLATES.length];
  EXTENDED_CORPUS.push({
    content: `${t.content} (Reference ID: #${1000 + i})`,
    channel: t.ch,
    sentiment: t.s,
    themeName: t.theme,
    featureArea: t.area,
    customer: `Feedback Respondent ${i + 1}`,
  });
}

async function seed() {
  await connectDB();
  console.log('\n🌱 Starting LOOP seed process...\n');

  console.log('🧹 Clearing existing database collections...');
  await Report.deleteMany({});
  await Embedding.deleteMany({});
  await Feedback.deleteMany({});
  await Theme.deleteMany({});
  await User.deleteMany({});
  await Workspace.deleteMany({});
  console.log('   Done.\n');

  // 1. Workspace
  console.log('🏢 Creating demo workspace: Acme Corp...');
  const workspace = await Workspace.create({ name: 'Acme Corp' });

  // 2. Users (Pass unhashed password to User.create so Mongoose pre-save hook hashes it once)
  console.log('👥 Creating demo users...');
  const admin = await User.create({ name: 'Alex Admin', email: 'admin@acme.com', passwordHash: 'Admin1234!', role: 'ADMIN', workspaceId: workspace._id });
  await User.create({ name: 'Sam Analyst', email: 'analyst@acme.com', passwordHash: 'Analyst1234!', role: 'ANALYST', workspaceId: workspace._id });
  await User.create({ name: 'Victor Viewer', email: 'viewer@acme.com', passwordHash: 'Viewer1234!', role: 'VIEWER', workspaceId: workspace._id });

  await Workspace.findByIdAndUpdate(workspace._id, { createdBy: admin._id });

  // 3. Themes
  console.log('🏷️  Creating 11 theme categories...');
  const themeMap = {};
  for (const def of THEME_DEFS) {
    const theme = await Theme.create({
      name: def.name,
      description: def.description,
      color: def.color,
      workspaceId: workspace._id,
    });
    themeMap[def.name] = theme;
  }

  // 4. Feedback Records & Pretrained Embeddings
  console.log(`💬 Creating ${EXTENDED_CORPUS.length} realistic feedback records & pre-computing pretrained sentence vectors...`);
  const now = new Date();
  const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

  const feedbackDocs = [];
  const embeddingDocs = [];

  for (const item of EXTENDED_CORPUS) {
    const theme = themeMap[item.themeName] || themeMap['Dashboard'];
    const createdAt = randomDate(sixMonthsAgo, now);
    const feedbackId = new mongoose.Types.ObjectId();

    feedbackDocs.push({
      _id: feedbackId,
      content: item.content,
      channel: item.channel,
      customerLabel: item.customer,
      sentiment: item.sentiment,
      sentimentScore: randomScore(item.sentiment),
      featureArea: item.featureArea || 'General',
      status: randomFrom(['NEW', 'NEW', 'REVIEWED', 'ACTIONED']),
      aiStatus: 'ANALYZED',
      aiProcessedAt: createdAt,
      aiRationale: `Categorized under ${item.themeName} (${item.featureArea})`,
      workspaceId: workspace._id,
      themes: [theme._id],
      createdAt,
      updatedAt: createdAt,
    });

    const vector = await generateEmbedding(item.content);
    embeddingDocs.push({
      feedbackId,
      workspaceId: workspace._id,
      vector,
      model: 'semantic-local-v1',
    });
  }

  await Feedback.insertMany(feedbackDocs);
  await Embedding.insertMany(embeddingDocs);

  console.log(`✅ Successfully seeded ${feedbackDocs.length} feedback items with ${embeddingDocs.length} pretrained sentence embeddings.\n`);
  console.log('Demo Account Credentials:');
  console.log('  Admin:   admin@acme.com   / Admin1234!');
  console.log('  Analyst: analyst@acme.com / Analyst1234!');
  console.log('  Viewer:  viewer@acme.com  / Viewer1234!\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
