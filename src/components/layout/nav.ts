import {
  Banknote,
  Boxes,
  CalendarRange,
  ClipboardList,
  Handshake,
  LayoutDashboard,
  type LucideIcon,
  PackageOpen,
  ReceiptText,
  ScrollText,
  Store,
  Truck,
  Users,
  UserRoundCog,
  Wallet,
} from "lucide-react";

export interface NavItem {
  title: string;
  /** Path relative to /admin/stores/[storeId] ("" = store dashboard). */
  segment: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** A link outside the store pages. */
export interface NavLink {
  title: string;
  href: string;
  icon: LucideIcon;
}

/** Everything a store can do — identical for every store. */
export const STORE_NAV: NavGroup[] = [
  {
    label: "მიმოხილვა",
    items: [
      { title: "დაფა", segment: "", icon: LayoutDashboard },
      { title: "პრისეილები", segment: "presale", icon: Handshake },
    ],
  },
  {
    label: "გაყიდვები",
    items: [
      { title: "ოპერაციები", segment: "operations", icon: ReceiptText },
      { title: "შეკვეთები", segment: "orders", icon: ClipboardList },
      { title: "ობიექტები", segment: "customers", icon: Users },
    ],
  },
  {
    label: "საწყობი",
    items: [
      { title: "პროდუქცია", segment: "products", icon: Boxes },
      { title: "მიღება", segment: "stock", icon: PackageOpen },
      { title: "მომწოდებლები", segment: "suppliers", icon: Truck },
    ],
  },
  {
    label: "ფინანსები",
    items: [
      { title: "სალარო", segment: "finance", icon: Wallet },
      { title: "თვის ბრუნვა", segment: "finance/monthly", icon: CalendarRange },
      { title: "ხელფასები", segment: "employees", icon: Banknote },
    ],
  },
];

/** The store pages a presale user may open (everything else is 404 for them). */
const PRESALE_SEGMENTS = new Set(["operations", "orders", "customers", "products", "finance"]);

export type NavRole = "super_admin" | "user" | "presale";

/** The store menu for a role: presale users get only their sales pages and their own cash book. */
export function storeNavFor(role: NavRole, viewing = false): NavGroup[] {
  if (role === "super_admin") return STORE_NAV;
  // „პრისეილები“ (what each presale user is working on) is for super admins only.
  // `viewing`: a super admin looking as a presale user also gets that user's „დაფა“.
  const allowed = (segment: string) =>
    role === "presale" ? PRESALE_SEGMENTS.has(segment) || (viewing && segment === "") : segment !== "presale";
  return STORE_NAV.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.segment)) })).filter(
    (g) => g.items.length,
  );
}

export const GLOBAL_NAV: NavLink[] = [
  { title: "ყველა მაღაზია", href: "/admin", icon: Store },
  { title: "ყველა შეკვეთა", href: "/admin/orders", icon: ClipboardList },
];

export const ADMIN_NAV: NavLink[] = [
  { title: "მაღაზიები", href: "/admin/settings/stores", icon: Store },
  { title: "მომხმარებლები", href: "/admin/settings/users", icon: UserRoundCog },
  { title: "აუდიტი", href: "/admin/settings/audit", icon: ScrollText },
];

export { storeHref } from "@/lib/routes";
