// Cloudflare Worker: desktop visitors get the "open on your phone" page (public/gate.html)
// instead of the site. Phones and tablets get the site as normal.
const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile|Silk|Kindle/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const accept = request.headers.get("accept") || "";

    // Only gate page loads; other files (images, favicon) and the gate page itself pass through.
    if (request.method !== "GET" || !accept.includes("text/html") || url.pathname === "/gate" || url.pathname === "/gate.html") {
      return env.ASSETS.fetch(request);
    }

    const ua = request.headers.get("user-agent") || "";
    const isMobile = request.headers.get("sec-ch-ua-mobile") === "?1" || MOBILE_UA.test(ua);
    // iPads on iPadOS send a Mac Safari user agent, so the server can't tell them apart
    // from a Mac. Let Mac Safari through; the page's own script checks for a touchscreen.
    const maybeIpad = /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Firefox|Edg\//.test(ua);

    // Logged to Workers Logs (Observability tab) so you can count them:
    //   gate_view = desktop visitor shown the "open on your phone" page
    //   qr_open   = visitor arrived from that QR code (?ref=qr)
    const fromQr = url.searchParams.get("ref") === "qr";
    const device = isMobile ? "mobile" : maybeIpad ? "mac-safari-or-ipad" : "desktop";

    let res;
    if (isMobile || maybeIpad) {
      if (fromQr) console.log(JSON.stringify({ event: "qr_open", device }));
      res = await env.ASSETS.fetch(request);
    } else {
      console.log(JSON.stringify({ event: "gate_view", device, qr_reopen_on_desktop: fromQr }));
      // "/gate" (not "/gate.html"): asset serving redirects .html URLs to the clean path.
      const gate = await env.ASSETS.fetch(new Request(new URL("/gate", url.origin), request));
      res = new Response(gate.body, { status: 200, headers: gate.headers });
    }
    // Responses differ by device, so stop shared caches from mixing them up.
    res = new Response(res.body, res);
    res.headers.set("Vary", "User-Agent, Sec-CH-UA-Mobile");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  },
};
