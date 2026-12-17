/**
 * Sets permissive Razorpay-compatible Content-Security-Policy and COOP headers
 * on hosted Razorpay Standard Checkout bridge pages so Helmet defaults do not
 * block Razorpay's external script, modal iframe, inline init, or API calls.
 */
function setRazorpayCheckoutHeaders(res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self' https://*.razorpay.com",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://*.razorpay.com",
      "script-src-attr 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https:",
      "img-src 'self' data: https:",
      "font-src 'self' data: https:",
      "frame-src 'self' https://api.razorpay.com https://*.razorpay.com",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://*.razorpay.com",
      "form-action 'self' https://*.razorpay.com",
    ].join('; ')
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
}

/**
 * Renders a distraction-free Razorpay checkout bridge page with no background card
 * or redundant Pay button behind Razorpay's popup; retry UI appears only on failure.
 */
function renderRazorpayBridgeHtml({ title, accentColor = '#FFB703', inlineScript }) {
  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #FAF7F2; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    #loaderWrap { display: flex; flex-direction: column; align-items: center; gap: 12px; color: #64748B; font-size: 13px; font-weight: 600; }
    .spinner { width: 32px; height: 32px; border: 3px solid #E2E8F0; border-top-color: ${accentColor}; border-radius: 50%; animation: spin 0.75s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    #statusWrap { display: none; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 20px; max-width: 340px; width: 100%; text-align: center; box-shadow: 0 8px 24px rgba(15,23,42,0.06); }
    #statusText { font-size: 14px; font-weight: 700; color: #0F172A; line-height: 1.45; }
    .err { color: #DC2626; }
    .ok { color: #059669; }
    #retryBtn { display: none; margin-top: 14px; background: ${accentColor}; color: #0F172A; font-weight: 800; border: none; padding: 12px 18px; border-radius: 10px; width: 100%; font-size: 14px; cursor: pointer; }
  </style>
</head>
<body>
  <div id="loaderWrap">
    <div class="spinner"></div>
    <div id="loaderText">Connecting to Razorpay...</div>
  </div>
  <div id="statusWrap">
    <div id="statusText"></div>
    <button id="retryBtn" type="button">Retry Payment</button>
  </div>
  <script>
    function notifyReady() {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ status: 'ready' }));
      }
    }
    function showLoader(msg) {
      document.getElementById('statusWrap').style.display = 'none';
      var lw = document.getElementById('loaderWrap');
      if (window.ReactNativeWebView && msg === 'Connecting to Razorpay...') {
        lw.style.display = 'none';
        return;
      }
      lw.style.display = 'flex';
      if (msg) document.getElementById('loaderText').innerText = msg;
    }
    function hideAllOverlay() {
      document.getElementById('loaderWrap').style.display = 'none';
      document.getElementById('statusWrap').style.display = 'none';
    }
    function showStatus(msg, cls, showRetry) {
      document.getElementById('loaderWrap').style.display = 'none';
      document.getElementById('statusWrap').style.display = 'block';
      var st = document.getElementById('statusText');
      st.className = cls || '';
      st.innerText = msg;
      document.getElementById('retryBtn').style.display = showRetry ? 'block' : 'none';
      notifyReady();
    }
    if (window.ReactNativeWebView) {
      document.getElementById('loaderWrap').style.display = 'none';
    }
    ${inlineScript}
  </script>
</body>
</html>`;
}

module.exports = { setRazorpayCheckoutHeaders, renderRazorpayBridgeHtml };
