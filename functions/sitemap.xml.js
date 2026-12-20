import { PAGES } from "./_lib/site.js";

// /sitemap.xml dibuat dinamis supaya URL-nya selalu memakai domain yang sedang dipakai.
export function onRequestGet({ request }) {
  const origin = new URL(request.url).origin;
  const urls = PAGES.map(
    (p) =>
      `  <url>\n    <loc>${origin}${p.path}</loc>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`
  ).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
