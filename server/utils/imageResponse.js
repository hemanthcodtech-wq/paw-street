/**
 * Stream a stored data:image base64 URI as an HTTP-cacheable binary response,
 * or redirect when the value is already a remote/relative URL.
 */
function sendImageValue(res, rawValue) {
  const raw = String(rawValue || '').trim();
  if (!raw) return res.status(404).end();

  if (raw.startsWith('data:')) {
    const match = raw.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) return res.status(404).end();
    const mimeType = match[1] || 'image/jpeg';
    const buf = Buffer.from(match[2], 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', buf.length);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.send(buf);
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return res.redirect(302, raw);
  }

  if (raw.startsWith('/')) {
    return res.redirect(302, `https://pawsnear.com${raw}`);
  }

  return res.status(404).end();
}

function getRequestApiBase(req) {
  const host = req.get('host') || 'pawsnear.com';
  const proto = host.includes('pawsnear.com')
    ? 'https'
    : (req.get('x-forwarded-proto') || req.protocol || 'https');
  return `${proto}://${host}`;
}

module.exports = { sendImageValue, getRequestApiBase };
