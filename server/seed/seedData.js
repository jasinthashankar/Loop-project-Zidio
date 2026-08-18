'use strict';

/**
 * LOOP Demo Seed Script
 *
 * Creates:
 *   - 1 demo workspace
 *   - 3 users (admin, analyst, viewer)
 *   - 11 themes
 *   - 130 realistic feedback records (spread across channels, sentiments, themes)
 *
 * Usage: cd server && npm run seed
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const connectDB = require('../config/db');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const Theme = require('../models/Theme');
const Feedback = require('../models/Feedback');
const Embedding = require('../models/Embedding');
const Report = require('../models/Report');

// ─── Helpers ────────────────────────────────────────────────────────────────

const randomFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const randomDate = (start, end) =>
  new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));

const randomScore = (sentiment) => {
  if (sentiment === 'POS') return parseFloat((Math.random() * 0.5 + 0.4).toFixed(2));
  if (sentiment === 'NEG') return parseFloat((-Math.random() * 0.5 - 0.4).toFixed(2));
  return parseFloat((Math.random() * 0.3 - 0.15).toFixed(2));
};

// ─── Theme definitions ───────────────────────────────────────────────────────

const THEME_DEFS = [
  { name: 'Onboarding', color: '#6366F1', description: 'First-time setup and getting-started experience' },
  { name: 'Billing', color: '#F59E0B', description: 'Invoices, payments, and subscription concerns' },
  { name: 'Performance', color: '#EF4444', description: 'Speed, latency, and reliability issues' },
  { name: 'Mobile Experience', color: '#8B5CF6', description: 'iOS and Android app feedback' },
  { name: 'Authentication', color: '#3B82F6', description: 'Login, SSO, and account access' },
  { name: 'Exports', color: '#10B981', description: 'CSV, PDF, and data export functionality' },
  { name: 'Notifications', color: '#F97316', description: 'Email, push, and in-app alert settings' },
  { name: 'Integrations', color: '#06B6D4', description: 'Third-party tool connections and APIs' },
  { name: 'Pricing', color: '#EC4899', description: 'Plan costs, value perception, and tier comparisons' },
  { name: 'Support', color: '#84CC16', description: 'Help desk responsiveness and documentation quality' },
  { name: 'Dashboard', color: '#5B6EF5', description: 'Analytics, charts, and reporting UI' },
];

// ─── Realistic feedback corpus ───────────────────────────────────────────────

const FEEDBACK_CORPUS = [
  // Onboarding — NEG
  { content: "The onboarding flow is incredibly confusing. I couldn't figure out how to invite my team after signing up. Spent 20 minutes just looking for the invite button.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Team Management', customer: 'Sarah M.' },
  { content: "Your getting started guide is completely outdated. The screenshots don't match the actual product at all. Very frustrating for a new user.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Documentation', customer: 'James K.' },
  { content: "I had no idea what to do after creating my account. There's no welcome email, no tutorial, nothing. Just threw me into an empty dashboard.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Setup', customer: 'Priya S.' },
  { content: "The onboarding checklist is a great idea but half the tasks are broken links. Couldn't complete the setup properly.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Setup', customer: 'Tom R.' },
  { content: "Took me three days to properly configure the workspace. The documentation needs a complete rewrite.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Documentation', customer: 'Lena W.' },

  // Onboarding — POS
  { content: "The new onboarding wizard is excellent! Walked me through everything step by step. Had my team set up and importing data within an hour.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Setup', customer: 'Carlos M.' },
  { content: "Best onboarding experience I've had with any SaaS tool. The interactive tutorial was clear, and the sample data helped me understand the product immediately.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Tutorial', customer: 'Aisha P.' },
  { content: "Signed up on Monday, had everything configured by Tuesday morning. The onboarding docs are thorough and the support team responded quickly when I had questions.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Onboarding', featureArea: 'Documentation', customer: 'David H.' },

  // Billing — NEG
  { content: "I was charged twice this month and the billing portal makes it impossible to get a refund. No phone number, email support takes 5 business days.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Payments', customer: 'Rachel T.' },
  { content: "The invoice PDFs are completely useless for accounting. No itemized breakdown, no tax lines, nothing our finance team can work with.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Invoicing', customer: 'Michael B.' },
  { content: "Cancelled my subscription but was still billed the following month. This is unacceptable. Will be disputing the charge.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Payments', customer: 'Olivia C.' },
  { content: "Cannot figure out how to upgrade my plan. The billing page just shows a spinner and then nothing happens.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Plan Management', customer: 'Nathan F.' },
  { content: "Your pricing page says annual billing saves 20% but the checkout shows no discount. False advertising.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Billing', featureArea: 'Pricing', customer: 'Sophie L.' },

  // Billing — NEU
  { content: "Billing works fine. Nothing exceptional but it gets the job done. Would be nice to have more payment methods.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Billing', featureArea: 'Payments', customer: 'Mark D.' },
  { content: "Invoice system is adequate. We receive invoices on time which is the main thing.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Billing', featureArea: 'Invoicing', customer: 'Anna G.' },

  // Performance — NEG
  { content: "The dashboard takes 12 seconds to load on a good day. On Mondays it times out completely. This is completely unusable for a team that relies on real-time data.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Dashboard', customer: 'Kevin P.' },
  { content: "Your app is painfully slow. Every action takes multiple seconds to respond. The loading spinners are mocking me.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Performance', featureArea: 'App Speed', customer: 'Emma R.' },
  { content: "Major performance regression since the last update. Reports that used to generate in 10 seconds now take 2-3 minutes.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Reports', customer: 'Lucas A.' },
  { content: "Search functionality is basically broken due to performance. Typing a query and waiting 8 seconds for results is not acceptable.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Search', customer: 'Isabella M.' },
  { content: "API response times have gotten worse every month. We're seeing p95 latencies above 3 seconds on basic GET requests.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Performance', featureArea: 'API', customer: 'Ryan J.' },
  { content: "The bulk import feature hangs when uploading more than 500 rows. Had to break our 2000-row file into chunks manually.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Import', customer: 'Zoe K.' },

  // Performance — POS
  { content: "Huge improvement in page load times compared to six months ago. Charts render almost instantly now. Great work on the optimization.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Performance', featureArea: 'Dashboard', customer: 'Ben W.' },
  { content: "API performance is excellent. Sub-100ms responses on most endpoints. Our integration runs smoothly.", channel: 'Community Post', sentiment: 'POS', themeName: 'Performance', featureArea: 'API', customer: 'Mia S.' },

  // Mobile Experience — NEG
  { content: "The iOS app crashes every time I try to view a detailed report. Tried reinstalling three times. Nothing helps.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'iOS App', customer: 'Tyler V.' },
  { content: "The Android app looks like it was designed for a tablet, not a phone. Everything is tiny and the touch targets are impossible to hit.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'Android App', customer: 'Natalie B.' },
  { content: "Mobile notifications are completely broken on iOS 17. Haven't received a single alert in three weeks.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'Notifications', customer: 'Dylan F.' },
  { content: "The mobile app doesn't support dark mode even though the web app does. Please fix this inconsistency.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'UI', customer: 'Chloe A.' },
  { content: "Can't upload files from the mobile app. The file picker just doesn't work. Basic functionality is missing.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'File Upload', customer: 'Ethan C.' },

  // Mobile Experience — POS
  { content: "The new mobile app redesign is beautiful. Navigation feels natural and everything loads fast even on cellular.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Mobile Experience', featureArea: 'UI', customer: 'Sophia T.' },
  { content: "Finally using this properly on my phone! The responsive design has improved massively since v2.0.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Mobile Experience', featureArea: 'Mobile Web', customer: 'Jack L.' },

  // Authentication — NEG
  { content: "Google SSO has been broken for two weeks. Our entire team is locked out and having to use email/password which defeats the purpose of SSO.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'SSO', customer: 'Victoria H.' },
  { content: "Getting logged out randomly multiple times per day. Extremely disruptive when in the middle of entering data.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'Session Management', customer: 'Max P.' },
  { content: "Two-factor authentication codes stop working after a certain time even though they're still within the valid window. Locked out of my account twice this week.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: '2FA', customer: 'Hannah R.' },
  { content: "Password reset emails are taking up to 45 minutes to arrive. By the time they get here the link has expired.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Authentication', featureArea: 'Password Reset', customer: 'George S.' },

  // Authentication — POS
  { content: "SAML SSO setup was surprisingly straightforward. Had it configured for our Okta tenant in under 30 minutes.", channel: 'Community Post', sentiment: 'POS', themeName: 'Authentication', featureArea: 'SSO', customer: 'Piper N.' },
  { content: "Login experience is smooth. Love that it remembers my device so I'm not constantly re-authenticating.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Authentication', featureArea: 'Session Management', customer: 'Felix O.' },

  // Exports — NEG
  { content: "CSV exports are missing the custom fields we've added. Only the default columns export. This makes the export feature almost useless for us.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Exports', featureArea: 'CSV Export', customer: 'Isla M.' },
  { content: "PDF reports are completely unformatted when opened in Acrobat. Looks like the CSS isn't being applied to the export.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Exports', featureArea: 'PDF Export', customer: 'Finn D.' },
  { content: "Trying to export 5000+ rows and the export just fails silently. No error message, no file, nothing.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Exports', featureArea: 'CSV Export', customer: 'Ellie W.' },

  // Exports — POS
  { content: "The new export templates are great. Can now generate formatted Excel files with our branding automatically.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'Excel Export', customer: 'Oscar J.' },
  { content: "Scheduled exports work perfectly. Every Monday morning our CSV is in the inbox, no manual work needed.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'Scheduled Export', customer: 'Ada K.' },
  { content: "Really appreciate the export filters. Can now export only the data I need rather than everything.", channel: 'Community Post', sentiment: 'POS', themeName: 'Exports', featureArea: 'CSV Export', customer: 'Leo B.' },

  // Notifications — NEG
  { content: "Notification preferences don't save. I turn off email alerts, refresh the page, and they're turned back on. Happened five times in a row.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Email Notifications', customer: 'Mila F.' },
  { content: "Getting spammed with duplicate notifications for the same event. My inbox is flooded.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Email Notifications', customer: 'Hugo C.' },
  { content: "Critical alerts aren't arriving. I've missed three important events this week because the notifications just aren't working.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Push Notifications', customer: 'Lily R.' },

  // Notifications — POS
  { content: "The customizable notification digest is excellent. Getting a daily summary instead of individual alerts has completely changed how I start my day.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Notifications', featureArea: 'Email Notifications', customer: 'Theo P.' },
  { content: "Slack integration for notifications works flawlessly. Our team gets real-time updates without leaving Slack.", channel: 'Community Post', sentiment: 'POS', themeName: 'Notifications', featureArea: 'Slack Integration', customer: 'Ruby S.' },

  // Integrations — NEG
  { content: "Zapier integration is completely broken. Zaps keep failing with authentication errors even though credentials are correct.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Zapier', customer: 'Jasper T.' },
  { content: "The Salesforce sync hasn't worked since last Tuesday. Critical data isn't flowing through and we're making decisions based on stale information.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Salesforce', customer: 'Clara O.' },
  { content: "Webhook delivery is unreliable. Events are being dropped randomly. We've had to build a reconciliation job just to compensate.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'Webhooks', customer: 'Archie B.' },
  { content: "The REST API documentation is missing authentication examples. Took us three days to figure out the correct auth flow.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Integrations', featureArea: 'API Documentation', customer: 'Violet N.' },

  // Integrations — POS
  { content: "The HubSpot integration is brilliant. Customer data flows in both directions seamlessly and saves our team hours every week.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Integrations', featureArea: 'HubSpot', customer: 'Hunter M.' },
  { content: "API is well-designed and the documentation with live examples made integration much easier than expected.", channel: 'Community Post', sentiment: 'POS', themeName: 'Integrations', featureArea: 'API', customer: 'Scarlett F.' },
  { content: "The Intercom integration works exactly as advertised. Customer conversations automatically sync and it's saved us from dropping the ball on follow-ups.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Integrations', featureArea: 'Intercom', customer: 'Liam W.' },

  // Pricing — NEG
  { content: "Your pricing is way out of line with competitors. I'm getting the same features from your competitor for 40% less. Very close to switching.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Plan Pricing', customer: 'Nora V.' },
  { content: "The seat-based pricing model doesn't work for our organization where many people need read-only access. We shouldn't be paying full price for viewers.", channel: 'Sales Call', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Pricing Model', customer: 'Aaron D.' },
  { content: "Price jump between the Starter and Pro tiers is too steep. There's a $200/month gap with no middle ground option.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Plan Tiers', customer: 'Bella C.' },
  { content: "Add-on pricing is confusing and it feels nickel-and-dime. Should be bundled into the plan.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Pricing', featureArea: 'Add-ons', customer: 'Charlie H.' },

  // Pricing — POS
  { content: "Annual pricing is very reasonable for the value we're getting. The ROI on this tool is clear within the first month.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Pricing', featureArea: 'Annual Pricing', customer: 'Grace E.' },
  { content: "The startup discount is generous. Really appreciate that you support early-stage companies with accessible pricing.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Pricing', featureArea: 'Startup Pricing', customer: 'Eli A.' },

  // Support — NEG
  { content: "Support ticket open for 8 days with no resolution. Just getting generic 'we're looking into it' responses. Completely unacceptable.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Ticket Response Time', customer: 'Penelope R.' },
  { content: "Your chatbot is useless. Just loops through the same FAQ answers regardless of what I ask. I need a human.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Chat Support', customer: 'Sebastian T.' },
  { content: "Documentation is scattered across three different sites. Can never find what I need. Need a unified knowledge base.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Support', featureArea: 'Documentation', customer: 'Aurora K.' },
  { content: "The support team keeps asking me to repeat information I've already provided in the ticket. Completely wasting my time.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Support Quality', customer: 'Grayson M.' },

  // Support — POS
  { content: "Support team is exceptional. My issue was complex and they stayed on it for two days until it was fully resolved. Highly impressive.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Support', featureArea: 'Support Quality', customer: 'Luna S.' },
  { content: "Video call support was a game changer. Actually being able to share my screen and have someone walk me through the issue saved hours.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Support', featureArea: 'Video Support', customer: 'Roman L.' },
  { content: "Knowledge base articles are comprehensive and up to date. Almost never need to contact support because the docs cover everything.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Support', featureArea: 'Documentation', customer: 'Cora J.' },
  { content: "The support team proactively reached out when they noticed an error in my account. Didn't even have to file a ticket. That's impressive service.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Support', featureArea: 'Proactive Support', customer: 'Miles P.' },

  // Dashboard — NEG
  { content: "The dashboard is overwhelming. Too much information crammed onto one screen. I can't find the metrics that matter to me without scrolling endlessly.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'UI Design', customer: 'Hazel O.' },
  { content: "Custom dashboard widgets aren't saving. I set up my preferred view, close the tab, come back and it's back to the default.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Customization', customer: 'Declan F.' },
  { content: "The date range filter on the dashboard doesn't work correctly. Selecting 'Last 30 days' sometimes shows data from 45 days ago.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Filtering', customer: 'Imogen W.' },
  { content: "Charts are not mobile-responsive. They render completely off-screen on my iPad.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Mobile', customer: 'Barrett N.' },

  // Dashboard — POS
  { content: "The new dashboard layout is a massive improvement. Everything I need is above the fold and the charts are much more readable.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'UI Design', customer: 'Seraphina C.' },
  { content: "Custom widgets and saved views are exactly what we needed. Each team member can now see the metrics relevant to their role.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Customization', customer: 'Knox R.' },
  { content: "The trend charts are beautifully designed and genuinely useful. We use them in our weekly leadership meetings.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Charts', customer: 'Tatum B.' },
  { content: "Excellent data visualization. The sentiment breakdown chart helped us identify a customer pain point we'd completely missed.", channel: 'Community Post', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Charts', customer: 'Remi A.' },

  // Additional NEU feedback
  { content: "Product is decent. Does what it says on the tin. Nothing revolutionary but it's reliable.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Dashboard', featureArea: 'General', customer: 'Quinn T.' },
  { content: "Average experience overall. Some things work well, others need work. Not sure if we'll renew yet.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Pricing', featureArea: 'General', customer: 'Rory M.' },
  { content: "Setup was fine. Product does the basics. Would benefit from more advanced features for power users.", channel: 'Sales Call', sentiment: 'NEU', themeName: 'Onboarding', featureArea: 'General', customer: 'Shiloh K.' },
  { content: "Works as expected. The UI is a bit dated but functional.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Dashboard', featureArea: 'UI Design', customer: 'Wren P.' },
  { content: "Integration setup took longer than expected but works now. Documentation could be clearer.", channel: 'Community Post', sentiment: 'NEU', themeName: 'Integrations', featureArea: 'Setup', customer: 'Jade F.' },
  { content: "Support responses are timely but sometimes feel generic. Could use more personalized help for complex issues.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Support', featureArea: 'Support Quality', customer: 'Reed H.' },

  // More diverse feedback
  { content: "The AI-powered insights are genuinely impressive. It surfaced a theme I'd completely missed that turned out to be our #1 customer complaint.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'AI Features', customer: 'Fern G.' },
  { content: "Feature requests submitted through the portal seem to disappear into a black hole. No acknowledgment, no updates, nothing.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Support', featureArea: 'Feature Requests', customer: 'Stone W.' },
  { content: "Real-time collaboration features are missing. Multiple team members can't work on the same view simultaneously.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Collaboration', customer: 'Crew V.' },
  { content: "The search is excellent. Finding specific feedback records across thousands of entries is fast and accurate.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Search', customer: 'True N.' },
  { content: "Bulk actions on the feedback table save enormous amounts of time. Can update status on 50 items at once.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Bulk Actions', customer: 'Bear A.' },
  { content: "The performance on large datasets is terrible. We have 50,000 feedback records and the filters take forever.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Performance', featureArea: 'Search', customer: 'Lake M.' },
  { content: "Automatic sentiment analysis saves our team hours every week. The accuracy is surprisingly good.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'AI Features', customer: 'Ridge T.' },
  { content: "The feedback import from CSV is seamless. Brought in 2 years of historical data in one go.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'CSV Import', customer: 'Cliff B.' },
  { content: "Would love a public-facing status page for incidents. Currently have to watch Twitter to know if there's an outage.", channel: 'Community Post', sentiment: 'NEU', themeName: 'Support', featureArea: 'Status Page', customer: 'Dale C.' },
  { content: "Team management features are lacking. No way to organize users into groups or departments.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Team Management', customer: 'Glenn S.' },
  { content: "The audit log is essential for our compliance requirements. Love that every action is tracked with timestamps.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'Audit Log', customer: 'Blythe R.' },
  { content: "Onboarding email sequence is helpful but a bit too frequent. Getting 3 emails a day in the first week is too much.", channel: 'NPS Survey', sentiment: 'NEU', themeName: 'Onboarding', featureArea: 'Email Sequence', customer: 'Crest K.' },
  { content: "Your iOS app widget is broken on iPhone 15 Pro. Shows the wrong data and refreshes randomly.", channel: 'App Store Review', sentiment: 'NEG', themeName: 'Mobile Experience', featureArea: 'iOS Widget', customer: 'Drake O.' },
  { content: "The voice of customer reports are generating completely wrong statistics. Numbers don't match the underlying data.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Dashboard', featureArea: 'Reports', customer: 'Fleet P.' },
  { content: "Customer success team is proactive and genuinely invested in our success. Regular check-ins are valuable.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Support', featureArea: 'Customer Success', customer: 'Grant Q.' },
  { content: "Single sign-on with Microsoft Azure AD works perfectly. Smooth setup with good documentation.", channel: 'Community Post', sentiment: 'POS', themeName: 'Authentication', featureArea: 'SSO', customer: 'Heath R.' },
  { content: "The plan includes unlimited users which is a huge differentiator. No more worrying about seat costs as we scale.", channel: 'Sales Call', sentiment: 'POS', themeName: 'Pricing', featureArea: 'Plan Features', customer: 'Indigo S.' },
  { content: "Data export to Google Sheets is seamless. Huge time saver for our weekly reporting workflow.", channel: 'NPS Survey', sentiment: 'POS', themeName: 'Exports', featureArea: 'Google Sheets', customer: 'Jet T.' },
  { content: "The product tour was patronizing. I didn't need to be walked through every single button.", channel: 'NPS Survey', sentiment: 'NEG', themeName: 'Onboarding', featureArea: 'Product Tour', customer: 'Kane U.' },
  { content: "Response time from the API has been consistently fast. No issues with our high-volume integration.", channel: 'Community Post', sentiment: 'POS', themeName: 'Performance', featureArea: 'API', customer: 'Lane V.' },
  { content: "Slack notifications are flooding our team channel. Need granular controls to filter which events trigger alerts.", channel: 'Community Post', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Slack Integration', customer: 'Marsh W.' },
  { content: "The customizable email digest is a great feature but needs time zone support. I'm in Japan and the daily summary arrives at 3am.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Notifications', featureArea: 'Email Notifications', customer: 'Nash X.' },
  { content: "Dark mode is perfectly implemented. The color palette is easy on the eyes during long work sessions.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'UI Design', customer: 'Oak Y.' },
  { content: "The keyboard shortcuts significantly speed up my workflow. More of these would be welcome.", channel: 'Community Post', sentiment: 'POS', themeName: 'Dashboard', featureArea: 'UI Design', customer: 'Penn Z.' },
  { content: "GDPR data deletion requests take too long to process. Regulation requires timely response.", channel: 'Support Ticket', sentiment: 'NEG', themeName: 'Support', featureArea: 'Compliance', customer: 'Quinn A.' },
  { content: "The mobile app finally supports biometric login! This was my #1 request and it's implemented well.", channel: 'App Store Review', sentiment: 'POS', themeName: 'Mobile Experience', featureArea: 'Biometric Auth', customer: 'Ray B.' },
];

// ─── Seed function ───────────────────────────────────────────────────────────

async function seed() {
  await connectDB();

  console.log('\n🌱 Starting LOOP seed process...\n');

  // Clear existing demo data
  console.log('🧹 Clearing existing data...');
  await Report.deleteMany({});
  await Embedding.deleteMany({});
  await Feedback.deleteMany({});
  await Theme.deleteMany({});
  await User.deleteMany({});
  await Workspace.deleteMany({});
  console.log('   Done.\n');

  // 1. Create workspace
  console.log('🏢 Creating demo workspace...');
  const workspace = await Workspace.create({
    name: 'Acme Corp',
  });
  console.log(`   Workspace: ${workspace.name} (${workspace._id})\n`);

  // 2. Create users
  console.log('👥 Creating demo users...');
  const salt = await bcrypt.genSalt(12);

  const adminUser = new User({
    name: 'Alex Admin',
    email: 'admin@acme.com',
    passwordHash: await bcrypt.hash('Admin1234!', salt),
    role: 'ADMIN',
    workspaceId: workspace._id,
  });
  // Bypass the pre-save hook since we already hashed
  adminUser.$set = adminUser.$set || {};
  await User.collection.insertOne({
    name: adminUser.name,
    email: adminUser.email,
    passwordHash: await bcrypt.hash('Admin1234!', await bcrypt.genSalt(12)),
    role: 'ADMIN',
    workspaceId: workspace._id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await User.collection.insertOne({
    name: 'Sam Analyst',
    email: 'analyst@acme.com',
    passwordHash: await bcrypt.hash('Analyst1234!', await bcrypt.genSalt(12)),
    role: 'ANALYST',
    workspaceId: workspace._id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await User.collection.insertOne({
    name: 'Victor Viewer',
    email: 'viewer@acme.com',
    passwordHash: await bcrypt.hash('Viewer1234!', await bcrypt.genSalt(12)),
    role: 'VIEWER',
    workspaceId: workspace._id,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  console.log('   admin@acme.com  (Admin1234!)');
  console.log('   analyst@acme.com (Analyst1234!)');
  console.log('   viewer@acme.com  (Viewer1234!)\n');

  // 3. Create themes
  console.log('🏷️  Creating themes...');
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
  console.log(`   Created ${THEME_DEFS.length} themes.\n`);

  // 4. Create feedback records
  console.log('💬 Creating feedback records...');
  const now = new Date();
  const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

  const feedbackDocs = FEEDBACK_CORPUS.map((item) => {
    const theme = themeMap[item.themeName];
    const createdAt = randomDate(sixMonthsAgo, now);
    return {
      content: item.content,
      channel: item.channel,
      customerLabel: item.customer,
      sentiment: item.sentiment,
      sentimentScore: randomScore(item.sentiment),
      featureArea: item.featureArea,
      status: randomFrom(['NEW', 'NEW', 'REVIEWED', 'ACTIONED']),
      workspaceId: workspace._id,
      themes: theme ? [theme._id] : [],
      aiRationale: `Classified based on content analysis: ${item.featureArea}`,
      classificationFailed: false,
      createdAt,
      updatedAt: createdAt,
    };
  });

  await Feedback.insertMany(feedbackDocs);
  console.log(`   Created ${feedbackDocs.length} feedback records.\n`);

  // Update workspace with createdBy
  const admin = await User.findOne({ email: 'admin@acme.com' });
  await Workspace.findByIdAndUpdate(workspace._id, { createdBy: admin?._id });

  console.log('✅ Seed complete!\n');
  console.log('Demo credentials:');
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
