import { AdminLoginButton } from "@/components/AdminLoginButton";
import { isAdminSession } from "@/lib/admin";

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
