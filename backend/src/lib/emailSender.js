let _testTransport = null;

function setEmailTransportForTest(fn) {
  _testTransport = typeof fn === 'function' ? fn : null;
}

/**
 * Sends a transactional password reset email using a configured provider
 * (Resend API or custom webhook). Never logs secret tokens.
 */
async function sendPasswordResetEmail({ to, resetUrl }) {
  if (_testTransport) {
    await _testTransport({ to, resetUrl });
    return { sent: true, provider: 'test' };
  }

  const from = process.env.EMAIL_FROM || 'TraCO2 <noreply@traco2.local>';
  const subject = 'TraCO2 Password Reset Request';
  const text = `You requested a password reset for your TraCO2 account. Use the following one-time link within 1 hour: ${resetUrl}`;
  const html = `<p>You requested a password reset for your TraCO2 account.</p><p><a href="${resetUrl}">Reset your password</a> (expires in 1 hour).</p>`;

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) {
      throw new Error(`Email provider responded with status ${res.status}`);
    }
    return { sent: true, provider: 'resend' };
  }

  if (process.env.EMAIL_WEBHOOK_URL) {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.EMAIL_WEBHOOK_SECRET) {
      headers.Authorization = `Bearer ${process.env.EMAIL_WEBHOOK_SECRET}`;
    }
    const res = await fetch(process.env.EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ from, to, subject, text, html }),
    });
    if (!res.ok) {
      throw new Error(`Email webhook responded with status ${res.status}`);
    }
    return { sent: true, provider: 'webhook' };
  }

  // Email delivery is not configured; do not log reset tokens or reveal account existence.
  console.warn('[auth] Password reset requested, but no email provider (RESEND_API_KEY or EMAIL_WEBHOOK_URL) is configured.');
  return { sent: false, provider: 'none' };
}

module.exports = { sendPasswordResetEmail, setEmailTransportForTest };
