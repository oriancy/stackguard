// Serves site/ as-is with strict Grade A+ security headers and deterministic /go/* 302 checkout/install redirects.
const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'sha256-7agNj98gaeIFadD5Bz67ZHC5taMxrQfVo6GFyIjtCww=' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.polar.sh https://cloudflareinsights.com https://waitlist.oriancy.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://buy.polar.sh https://waitlist.oriancy.com"
};

const GO_REDIRECTS = {
  "/go/team": "https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF?discount_code=FOUNDING",
  "/go/pro-team": "https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF?discount_code=FOUNDING",
  "/go/solo": "https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe",
  "/go/pro-solo": "https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe",
  "/go/quartet": "https://buy.polar.sh/polar_cl_xiP6MgTNEa7FvtiUf53Vh8FB3UvMM1QYjR0mH0VbT6Y?discount_code=FOUNDING",
  "/go/quartet-solo": "https://buy.polar.sh/polar_cl_xiP6MgTNEa7FvtiUf53Vh8FB3UvMM1QYjR0mH0VbT6Y?discount_code=FOUNDING",
  "/go/quartet-team": "https://buy.polar.sh/polar_cl_hnJpkutnVnBghDVEi8mMHl9kWItLkTCf6kN440UiWh1",
  "/go/openvsx": "https://open-vsx.org/extension/oriancy/stackguard",
  "/go/vsix": "https://github.com/oriancy/stackguard/releases/latest",
  "/go/github": "https://github.com/oriancy/stackguard",
  "/go/report": "https://stackguard.oriancy.com/sample-audit-report.html"
};

function cacheControlFor(pathname) {
  if (pathname.endsWith(".html")) return "public, max-age=300, must-revalidate";
  if (/\.(?:m?js|css)$/.test(pathname)) return "public, max-age=3600, stale-while-revalidate=86400";
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cleanPath = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    if (Object.prototype.hasOwnProperty.call(GO_REDIRECTS, cleanPath)) {
      const headers = new Headers(SECURITY_HEADERS);
      headers.set("Location", GO_REDIRECTS[cleanPath]);
      headers.set("Cache-Control", "no-store");
      return new Response(null, { status: 302, headers });
    }
    if (url.pathname === "/") url.pathname = "/index.html";
    const resp = await env.ASSETS.fetch(new Request(url, request));
    const headers = new Headers(resp.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(key, value);
    }
    const cc = cacheControlFor(url.pathname);
    if (cc) headers.set("Cache-Control", cc);
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers,
    });
  },
};
