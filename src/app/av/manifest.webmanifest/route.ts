/**
 * Web App Manifest for AV Collections as its own installable app.
 *
 * Same origin and database as the Home hub, but `scope` and `id` differ, so
 * browsers treat it as a separate app with its own icon, name and window.
 * Navigation outside /av/ (e.g. the Home hub) leaves the app window.
 */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    id: "/av",
    name: "AV Collections",
    short_name: "AV Collections",
    description: "Sales bills, jewellery stock and cash book for AV Collections.",
    start_url: "/av",
    scope: "/av/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f2f7",
    theme_color: "#fbf5ea",
    categories: ["business", "finance"],
    icons: [
      { src: "/icons/av-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/av-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/av-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Sales", url: "/av/sales" },
      { name: "Stock", url: "/av/stock" },
      { name: "Statement", url: "/av/statement" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
