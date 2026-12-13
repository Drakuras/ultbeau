// Cloudflare Pages middleware: desktop visitors get gate.html ("open on your phone")
// instead of the site. Phones and tablets get the site as normal.
const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile|Silk|Kindle/i;

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Only gate page loads; let other files (images, favicon, gate.html itself) through.
  const accept = request.headers.get("accept") || "";
  if (request.method !== "GET" || !accept.includes("text/html") || url.pathname === "/gate.html" || url.pathname === "/gate") {
    return next();
  }

  const ua = request.headers.get("user-agent") || "";
  const chMobile = request.headers.get("sec-ch-ua-mobile"); // "?1" on mobile Chromium
  const isMobile = chMobile === "?1" || MOBILE_UA.test(ua);
  // iPads on iPadOS send a Mac Safari user agent, so the server can't tell them apart
  // from a Mac. Let Mac Safari through; the page's own script checks for a touchscreen.
  const maybeIpad = /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Firefox|Edg\//.test(ua);

  let res;
  if (isMobile || maybeIpad) {
    res = await next();
  } else {
    const gate = await env.ASSETS.fetch(new URL("/gate.html", url.origin));
    res = new Response(gate.body, { status: 200, headers: gate.headers });
  }
  // Responses differ by device, so stop shared caches from mixing them up.
  res = new Response(res.body, res);
  res.headers.set("Vary", "User-Agent, Sec-CH-UA-Mobile");
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
