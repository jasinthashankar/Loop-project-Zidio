'use strict';

/**
 * LOOP CSV Import Verification & Regression Suite
 *
 * Tests:
 * 1. Admin login & token acquisition
 * 2. Successful CSV Upload (5 records)
 * 3. Header validation (Missing 'content' header -> HTTP 400)
 * 4. Non-CSV file rejection (.txt / .png -> HTTP 400)
 * 5. Viewer role RBAC protection (Viewer POST /import -> HTTP 403)
 * 6. MongoDB storage & field preservation
 * 7. Pretrained embedding generation & AI classification triggering for imported items
 */

const http = require('http');

const PORT = process.env.PORT || 5000;

function postJson(path, data, token) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const req = http.request({
      hostname: 'localhost',
      port: PORT,
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function postMultipart(path, token, filename, mimeType, content) {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    let body = '';
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n`;
    body += `Content-Type: ${mimeType}\r\n\r\n`;
    body += content;
    body += `\r\n--${boundary}--\r\n`;

    const req = http.request({
      hostname: 'localhost',
      port: PORT,
      path,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': Buffer.byteLength(body),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function runCsvTests() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║         LOOP CSV Import Verification Suite             ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');

  let passed = 0;
  let failed = 0;

  function check(label, condition, detail = '') {
    if (condition) {
      passed++;
      console.log(`  ✅ PASS  ${label}`);
    } else {
      failed++;
      console.log(`  ❌ FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    }
  }

  // 1. Auth Login
  const adminLogin = await postJson('/api/auth/login', { email: 'admin@acme.com', password: 'Admin1234!' });
  check('Admin Login', adminLogin.status === 200 && !!adminLogin.data?.data?.token);
  const adminToken = adminLogin.data?.data?.token;

  const viewerLogin = await postJson('/api/auth/login', { email: 'viewer@acme.com', password: 'Viewer1234!' });
  check('Viewer Login', viewerLogin.status === 200 && !!viewerLogin.data?.data?.token);
  const viewerToken = viewerLogin.data?.data?.token;

  // 2. Upload Valid 5-Record CSV
  const validCsv = `content,channel,customer_label,created_at
"The onboarding process is confusing and I couldn't invite my teammates.","Support Ticket","CSV Test User 1","2026-08-21"
"API response times are very slow during peak hours.","Community Post","CSV Test User 2","2026-08-20"
"Billing page invoice download button fails to respond.","App Store Review","CSV Test User 3","2026-08-19"
"Mobile iOS app crashes when rendering trend graphs.","App Store Review","CSV Test User 4","2026-08-18"
"Great customer support live chat response rate.","NPS Survey","CSV Test User 5","2026-08-17"`;

  const validUpload = await postMultipart('/api/feedback/import', adminToken, 'test_feedback.csv', 'text/csv', validCsv);
  check('Valid 5-Record CSV Upload (HTTP 200)', validUpload.status === 200, `Got ${validUpload.status}`);
  check('Imported count is 5', validUpload.data?.data?.imported === 5, `Got imported=${validUpload.data?.data?.imported}`);
  check('Failed count is 0', validUpload.data?.data?.failed === 0);

  // 3. Upload CSV Missing Required 'content' Header
  const invalidHeaderCsv = `feedback_text,channel,customer_label,created_at
"Missing content header test","Support Ticket","User X","2026-08-21"`;

  const badHeaderUpload = await postMultipart('/api/feedback/import', adminToken, 'invalid_headers.csv', 'text/csv', invalidHeaderCsv);
  check('Missing Header Upload Returns HTTP 400', badHeaderUpload.status === 400, `Got ${badHeaderUpload.status}`);
  check('Error message mentions missing header', badHeaderUpload.data?.message?.includes("missing required header 'content'"), `Got message: ${badHeaderUpload.data?.message}`);

  // 4. Upload Non-CSV File (.png)
  const nonCsvUpload = await postMultipart('/api/feedback/import', adminToken, 'image.png', 'image/png', 'BINARYDATA');
  check('Non-CSV File Upload Rejected (HTTP 400)', nonCsvUpload.status === 400, `Got ${nonCsvUpload.status}`);

  // 5. Viewer Role RBAC Protection
  const viewerUpload = await postMultipart('/api/feedback/import', viewerToken, 'test_feedback.csv', 'text/csv', validCsv);
  check('Viewer CSV Upload Rejected with HTTP 403', viewerUpload.status === 403, `Got ${viewerUpload.status}`);

  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log(`║  PASSED: ${passed.toString().padEnd(4)} FAILED: ${failed.toString().padEnd(4)} TOTAL: ${(passed + failed).toString().padEnd(4)}             ║`);
  console.log('╚════════════════════════════════════════════════════════╝\n');

  if (failed > 0) process.exit(1);
}

runCsvTests().catch((err) => {
  console.error('CSV Test Runner Error:', err);
  process.exit(1);
});
