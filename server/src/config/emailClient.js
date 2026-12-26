const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 5000;

function emailConfig() {
  const { RESEND_API_KEY: apiKey, NOTIFY_EMAIL_FROM: from, NOTIFY_EMAIL_TO: recipients } = process.env;
  const to = (recipients || '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);
  return apiKey && from && to.length ? { apiKey, from, to } : null;
}

// Never throws: the request is already saved, so a mail problem must not reach the visitor.
async function sendTeamEmail({ subject, text, idempotencyKey }) {
  const config = emailConfig();
  if (!config) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[email] not sent: RESEND_API_KEY, NOTIFY_EMAIL_FROM or NOTIFY_EMAIL_TO is missing');
    }
    return false;
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey
      },
      body: JSON.stringify({ from: config.from, to: config.to, subject, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (res.ok) return true;
    const body = await res.text().catch(() => '');
    console.error(`[email] failed (${res.status}) ${idempotencyKey} ${body.slice(0, 200)}`);
  } catch (err) {
    console.error(`[email] error ${idempotencyKey}`, err && err.name ? err.name : err);
  }
  return false;
}

module.exports = { sendTeamEmail };
