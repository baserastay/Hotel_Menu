import { getSession, canViewQr } from "@/lib/auth";
import { AdminShell, type NavItem } from "@/components/admin/shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const role = s.isSuper ? "super_admin" : s.selectedId ? s.roleFor(s.selectedId) : null;

  let nav: NavItem[];
  if (s.isSuper) {
    nav = [
      { href: "/admin", label: "Overview", icon: "overview" },
      { href: "/admin/orders", label: "Orders", icon: "orders" },
      { href: "/admin/records", label: "Order Records", icon: "chart" },
      { href: "/admin/rooms", label: "Rooms", icon: "rooms" },
      { href: "/admin/properties", label: "Properties", icon: "building" },
      { href: "/admin/qr", label: "QR Code Management", icon: "qr" },
      { href: "/admin/categories", label: "Food Categories", icon: "tags" },
      { href: "/admin/menu", label: "Food Menu", icon: "menu" },
      { href: "/admin/availability", label: "Daily Availability", icon: "toggle" },
      { href: "/admin/breakfast", label: "Breakfast Management", icon: "coffee" },
      { href: "/admin/hotel-info", label: "Hotel Information", icon: "info" },
      { href: "/admin/users", label: "User Management", icon: "users" },
      { href: "/admin/logs", label: "Activity Logs", icon: "history" },
      { href: "/admin/reports", label: "Reports", icon: "chart" },
      { href: "/admin/settings", label: "Settings", icon: "settings" },
    ];
  } else if (role === "property_admin") {
    nav = [
      { href: "/admin", label: "Overview", icon: "overview" },
      { href: "/admin/orders", label: "Orders", icon: "orders" },
      { href: "/admin/records", label: "Order Records", icon: "chart" },
      { href: "/admin/rooms", label: "Rooms", icon: "rooms" },
      { href: "/admin/categories", label: "Food Categories", icon: "tags" },
      { href: "/admin/menu", label: "Food Menu", icon: "menu" },
      { href: "/admin/availability", label: "Daily Availability", icon: "toggle" },
      { href: "/admin/breakfast", label: "Breakfast Management", icon: "coffee" },
      { href: "/admin/hotel-info", label: "Hotel Information", icon: "info" },
      ...(s.selectedId && canViewQr(s, s.selectedId) ? [{ href: "/admin/qr", label: "QR Codes", icon: "qr" } as NavItem] : []),
      { href: "/admin/logs", label: "Activity History", icon: "history" },
    ];
  } else {
    nav = [
      { href: "/admin", label: "Today", icon: "overview" },
      { href: "/admin/orders", label: "Orders", icon: "orders" },
      { href: "/admin/records", label: "Order Records", icon: "chart" },
      { href: "/admin/availability", label: "Daily Availability", icon: "toggle" },
      { href: "/admin/breakfast", label: "Breakfast", icon: "coffee" },
      { href: "/admin/menu", label: "View Menu", icon: "menu" },
      { href: "/admin/hotel-info", label: "Hotel Name", icon: "info" },
    ];
  }

  return (
    <AdminShell
      nav={nav}
      user={{ name: s.fullName, email: s.email, roleLabel: role === "super_admin" ? "Super Admin" : role === "property_admin" ? "Property Admin" : role === "reception" ? "Reception" : "No access" }}
      properties={s.properties.map((p) => ({ id: p.id, name: p.name, city: p.city }))}
      selectedId={s.selectedId}
      allowAll={s.isSuper}
    >
      {s.properties.length === 0 && !s.isSuper ? (
        <div className="rounded-2xl border border-line bg-white p-10 text-center">
          <p className="font-medium">You are not assigned to any property yet.</p>
          <p className="mt-1 text-sm text-muted">Ask the owner to assign you to a property.</p>
        </div>
      ) : children}
    </AdminShell>
  );
}
