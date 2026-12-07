// Serves site/ as-is with strict Grade A+ security headers: "/" -> index.html, *.html served directly (200, no clean-URL redirect).
const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'sha256-7agNj98gaeIFadD5Bz67ZHC5taMxrQfVo6GFyIjtCww=' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.polar.sh https://cloudflareinsights.com https://waitlist.oriancy.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://buy.polar.sh https://waitlist.oriancy.com"
};

function cacheControlFor(pathname) {
  if (pathname.endsWith(".html")) return "public, max-age=300, must-revalidate";
  if (/\.(?:m?js|css)$/.test(pathname)) return "public, max-age=3600, stale-while-revalidate=86400";
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
