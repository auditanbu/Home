import Link from "next/link";

import { AdminLoginButton } from "@/components/AdminLoginButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isAdminSession } from "@/lib/admin";

export const dynamic = "force-dynamic";

const MODULES = [
  {
    href: "/grocery",
    name: "Grocery",
    description: "Plan monthly lists, shop with price history, export a print sheet.",
    accent: "bg-ios-blue-soft text-ios-blue",
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path
          d="M4 5h2l1.2 10.2a2 2 0 0 0 2 1.8h7.6a2 2 0 0 0 2-1.7L20 8H6.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="10" cy="20" r="1.4" fill="currentColor" />
        <circle cx="16.5" cy="20" r="1.4" fill="currentColor" />
      </svg>
    ),
  },
  {
    href: "/expenses",
    name: "Expenses",
    description: "Log what the household spends, split a bill, settle up, keep a category in budget.",
    accent: "bg-ios-blue-soft text-ios-blue",
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <rect
          x="3"
          y="6"
          width="18"
          height="13"
          rx="2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M3 10.5h18M7 15h4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    href: "/petrol",
    name: "Petrol Card",
    description: "Log refuels by vehicle, track spend against a monthly budget.",
    accent: "bg-ios-orange/15 text-ios-orange",
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path
          d="M6 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M6 20h9M6 11h9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15 9.5h1.6L19 12v5.2a1.3 1.3 0 0 1-2.6 0V15a1 1 0 0 0-1-1H15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    href: "/family",
    name: "Family Tree",
    description: "Browse the family tree, and add new members as the family grows.",
    accent: "bg-ios-green-soft text-ios-green",
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <circle cx="8.5" cy="7" r="2.75" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="16" cy="9.5" r="2.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path
          d="M3.5 19v-1.5a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4V19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M14 19v-1a3.4 3.4 0 0 1 3.2-3.4h.3a3.2 3.2 0 0 1 3 3.2V19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
] as const;

/** The jewellery business — shown to admin only, like everything inside it. */
const AV_MODULE = {
  href: "/av",
  name: "AV Collections",
  description: "Sales bills, jewellery stock and the cash book for the fancy jewellery business.",
  accent: "bg-[#b0266e]/15 text-[#c2357e]",
  icon: (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      <path
        d="M6.5 4h11l3 4.5L12 20 3.5 8.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M3.5 8.5h17M9 4l3 16M15 4l-3 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  ),
};

export default async function DashboardPage() {
  const modules = (await isAdminSession()) ? [...MODULES, AV_MODULE] : MODULES;
  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-3 pt-2">
        <div>
          <p className="text-[13px] font-medium uppercase tracking-wide text-ios-label-2">
            Household
          </p>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight">Home</h1>
        </div>
        <div className="flex flex-none items-center gap-2">
          <AdminLoginButton />
          <ThemeToggle />
        </div>
      </header>

      <section className="space-y-3">
        {modules.map((module) => (
          <Link
            key={module.href}
            href={module.href}
            className="ios-card flex items-center gap-4 p-5 active:opacity-70"
          >
            <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-2xl ${module.accent}`}>
              {module.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[19px] font-semibold tracking-tight">{module.name}</span>
              <span className="block text-[14px] text-ios-label-2">{module.description}</span>
            </span>
            <svg viewBox="0 0 24 24" className="h-5 w-5 flex-none text-ios-label-3" aria-hidden>
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        ))}
      </section>
    </div>
  );
}
