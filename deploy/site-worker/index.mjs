// Serves site/ as-is with strict security headers: "/" -> index.html, *.html served directly.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") url.pathname = "/index.html";
    const resp = await env.ASSETS.fetch(new Request(url, request));
    const headers = new Headers(resp.headers);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set("X-Frame-Options", "DENY");
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
  },
};
