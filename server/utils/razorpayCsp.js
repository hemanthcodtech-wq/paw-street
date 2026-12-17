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

module.exports = { setRazorpayCheckoutHeaders };
