const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const { ensureTestSeed, buildRegistrationPayload } = require('./helpers/seedTestDb');

const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Security, File Validation, PDF Upload & Private Downloads (TDD)', () => {
  let server;
  let baseUrl;
  let ownerToken;
  let otherToken;

  before(async () => {
    await ensureTestSeed();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const reg1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'File Owner' })),
    });
    ownerToken = (await reg1.json()).accessToken;

    const reg2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildRegistrationPayload({ fullName: 'Other User' })),
    });
    otherToken = (await reg2.json()).accessToken;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test('GET /api/health reports database mode explicitly', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.database, 'firebase-rtdb');
    assert.strictEqual(body.mode, 'in-memory-mock');
  });

  test('Avatar upload rejects SVG and spoofed images, accepts real PNG via public files endpoint', async () => {
    // 1. Reject SVG
    const svgFd = new FormData();
    svgFd.append('avatar', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: 'image/svg+xml' }), 'evil.svg');
    const svgRes = await fetch(`${baseUrl}/api/user/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: svgFd,
    });
    assert.strictEqual(svgRes.status, 400);

    // 2. Reject spoofed PNG (HTML/text renamed to .png)
    const spoofFd = new FormData();
    spoofFd.append('avatar', new Blob(['<html><body>not a png</body></html>'], { type: 'image/png' }), 'spoof.png');
    const spoofRes = await fetch(`${baseUrl}/api/user/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: spoofFd,
    });
    assert.strictEqual(spoofRes.status, 400);

    // 3. Accept valid PNG and serve via public endpoint with nosniff
    const pngFd = new FormData();
    pngFd.append('avatar', new Blob([TINY_PNG], { type: 'image/png' }), 'avatar.png');
    const pngRes = await fetch(`${baseUrl}/api/user/profile/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: pngFd,
    });
    assert.strictEqual(pngRes.status, 200);
    const { profile_pic_url } = await pngRes.json();
    assert.ok(profile_pic_url.startsWith('/api/files/public/avatars/'));

    const fetchImg = await fetch(`${baseUrl}${profile_pic_url}`);
    assert.strictEqual(fetchImg.status, 200);
    assert.strictEqual(fetchImg.headers.get('x-content-type-options'), 'nosniff');
  });

  test('PDF electricity bill upload parses real PDF, blocks public /uploads/bills, and enforces owner-only download', async () => {
    // 1. Reject fake PDF
    const badFd = new FormData();
    badFd.append('energy_source', 'grid');
    badFd.append('bill', new Blob(['Not a real PDF file'], { type: 'application/pdf' }), 'fake.pdf');
    const badRes = await fetch(`${baseUrl}/api/emissions/electricity/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: badFd,
    });
    assert.strictEqual(badRes.status, 400);

    // 2. Upload real sample_electricity_bill.pdf
    const pdfPath = path.resolve(__dirname, '../../sample_electricity_bill.pdf');
    const pdfBuf = fs.readFileSync(pdfPath);
    const goodFd = new FormData();
    goodFd.append('energy_source', 'grid');
    goodFd.append('bill', new Blob([pdfBuf], { type: 'application/pdf' }), 'sample_electricity_bill.pdf');

    const okRes = await fetch(`${baseUrl}/api/emissions/electricity/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: goodFd,
    });
    assert.strictEqual(okRes.status, 201);
    const body = await okRes.json();
    assert.strictEqual(body.units, 350);
    assert.strictEqual(body.co2e_kg, 287);
    assert.ok(body.bill_download_url);

    // 3. Direct /uploads/bills access is forbidden
    const pubBlock = await fetch(`${baseUrl}/uploads/bills/anything.pdf`);
    assert.strictEqual(pubBlock.status, 403);

    // 4. Unauthenticated and other-user downloads rejected
    const unauthDl = await fetch(`${baseUrl}${body.bill_download_url}`);
    assert.strictEqual(unauthDl.status, 401);

    const otherDl = await fetch(`${baseUrl}${body.bill_download_url}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.strictEqual(otherDl.status, 404);

    // 5. Owner download succeeds
    const ownerDl = await fetch(`${baseUrl}${body.bill_download_url}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.strictEqual(ownerDl.status, 200);
    assert.strictEqual(ownerDl.headers.get('content-type'), 'application/pdf');
  });

  test('Project evidence files are stored privately and require owner authentication to download', async () => {
    const createProj = await fetch(`${baseUrl}/api/goals/projects`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Solar Array', category: 'rooftop_solar' }),
    });
    const { project } = await createProj.json();

    const fd = new FormData();
    fd.append('evidence', new Blob(['%PDF-1.4 evidence content'], { type: 'application/pdf' }), 'evidence.pdf');
    const upRes = await fetch(`${baseUrl}/api/goals/projects/${project.id}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: fd,
    });
    assert.strictEqual(upRes.status, 201);
    const upBody = await upRes.json();
    const evUrl = upBody.project.evidence_files[0].url;
    assert.ok(evUrl.startsWith('/api/goals/projects/'));

    // Public /uploads/evidence blocked
    const pubBlock = await fetch(`${baseUrl}/uploads/evidence/${upBody.project.evidence_files[0].filename}`);
    assert.strictEqual(pubBlock.status, 403);

    // Other user blocked
    const otherRes = await fetch(`${baseUrl}${evUrl}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.strictEqual(otherRes.status, 404);

    // Owner succeeds
    const ownerRes = await fetch(`${baseUrl}${evUrl}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.strictEqual(ownerRes.status, 200);
  });
});
