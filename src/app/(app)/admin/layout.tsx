import { AdminTabs } from "./tabs";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
      <AdminTabs />
      {children}
    </div>
  );
}
