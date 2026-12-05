import type { Metadata, Viewport } from "next";

import { AdminLoginButton } from "@/components/AdminLoginButton";
import { isAdminSession } from "@/lib/admin";

/** AV Collections installs as its own app: own manifest (scope /av/), name and icons. */
export const metadata: Metadata = {
  title: "AV Collections",
  description: "Sales bills, jewellery stock and cash book for AV Collections.",
  applicationName: "AV Collections",
  manifest: "/av/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AV Collections", statusBarStyle: "default" },
  icons: { icon: "/icons/av-512.png", apple: "/icons/av-apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#7a1f3d" };

/**
 * The whole module is admin-only: purchase prices and profit are not for
 * every family member who opens the app. Each action re-checks on the server.
 */
export default async function AvLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdminSession())) {
    return (
      <div className="space-y-6 pt-2">
        <div>
          <p className="text-[13px] font-medium uppercase tracking-wide text-ios-label-2">Business</p>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight">AV Collections</h1>
        </div>
        <div className="ios-card flex items-center justify-between gap-4 p-5">
          <p className="text-[15px] text-ios-label-2">
            Sales, stock and the cash book are private. Unlock with the admin PIN to continue.
          </p>
          <AdminLoginButton />
        </div>
      </div>
    );
  }
  return children;
}
