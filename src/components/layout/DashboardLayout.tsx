import { ReactNode, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/sonner";
import { resetDemoState } from "@/demo/demoData";
import {
  BarChart,
  Boxes,
  FileSpreadsheet,
  Home,
  List,
  LogOut,
  Menu,
  Settings,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";

interface DashboardLayoutProps {
  children: ReactNode;
}

const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { user, logout, hasPermission, isDemoMode } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    toast.success("Logged out successfully");
    navigate("/login");
  };

  const handleResetDemo = () => {
    if (!window.confirm("Reset this browser's demo data and return to the original sample?")) return;
    resetDemoState();
    window.location.replace(new URL(`${import.meta.env.BASE_URL}demo`, window.location.origin));
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase();
  };

  // Helper function to normalize URLs by removing duplicate slashes in the path part
  const normalizeUrl = (url: string): string => {
    try {
      const urlObj = new URL(url);
      // Replace multiple slashes in pathname with a single slash
      urlObj.pathname = urlObj.pathname.replace(/\/{2,}/g, "/");
      return urlObj.toString();
    } catch {
      // If invalid URL, return as is
      return url;
    }
  };

  return (
    <div className="flex h-screen bg-background">
      {/* Mobile sidebar toggle */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="rounded-lg bg-card/95 shadow-sm backdrop-blur"
        >
          {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
        </Button>
      </div>

      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 w-[264px] transform bg-sidebar text-sidebar-foreground z-40 border-r border-sidebar-border shadow-[8px_0_32px_rgba(15,23,42,0.06)] transition-transform duration-200 ease-out ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:inset-y-3 lg:left-3 lg:h-[calc(100%-24px)] lg:w-60 lg:translate-x-0 lg:rounded-2xl lg:border lg:shadow-[0_12px_36px_rgba(15,23,42,0.08)] lg:overflow-y-auto`}
      >
        <div className="flex flex-col h-full">
          <div className="p-5">
            <div className="flex h-11 items-center gap-3 px-1 mb-5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <FileSpreadsheet className="h-5 w-5" />
              </span>
              <span className="text-[17px] font-semibold tracking-tight">Excel Flow</span>
            </div>

            <div className="space-y-1">
              <NavLinkItem to="/dashboard" icon={<Home size={18} />} label="Dashboard" onNavigate={() => setSidebarOpen(false)} />
              <NavLinkItem
                to="/sales"
                icon={<BarChart size={18} />}
                label="Sales Analysis"
                onNavigate={() => setSidebarOpen(false)}
              />
              <NavLinkItem
                to="/data-entry"
                icon={<FileSpreadsheet size={18} />}
                label="Data Entry"
                onNavigate={() => setSidebarOpen(false)}
              />
              <NavLinkItem
                to="/sales-list"
                icon={<List size={18} />}
                label="Sales Records"
                onNavigate={() => setSidebarOpen(false)}
              />
              <NavLinkItem
                to="/pos"
                icon={<ShoppingCart size={18} />}
                label="Point of Sale"
                onNavigate={() => setSidebarOpen(false)}
              />
              <NavLinkItem
                to="/inventory"
                icon={<Boxes size={18} />}
                label="Inventory"
                onNavigate={() => setSidebarOpen(false)}
              />
              
              {hasPermission("admin") && (
                <NavLinkItem
                  to="/user-management"
                  icon={<Users size={18} />}
                  label="User Management"
                  onNavigate={() => setSidebarOpen(false)}
                />
              )}
              
              {hasPermission("manager") && (
                <NavLinkItem
                  to="/settings"
                  icon={<Settings size={18} />}
                  label="Settings"
                  onNavigate={() => setSidebarOpen(false)}
                />
              )}
            </div>
          </div>

          <div className="mt-auto p-3 border-t border-sidebar-border">
            {user && (
              <div className="flex items-center justify-between rounded-xl px-1 py-1">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar className="h-9 w-9 border border-sidebar-border">
                    <AvatarImage src={normalizeUrl(user.avatarUrl)} alt={user.name} />
                    <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{user.name}</p>
                    <p className="text-xs text-sidebar-foreground/70 capitalize">
                      {user.role}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                  className="text-sidebar-foreground hover:text-sidebar-foreground/80 hover:bg-sidebar-accent"
                >
                  <LogOut size={18} />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto lg:pl-[252px]">
        <main className="p-4 pt-16 md:p-6 lg:p-8 lg:pt-8 max-w-[1500px] mx-auto animate-[fade-in_180ms_ease-out]">
          {isDemoMode && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-primary/15 bg-primary/[0.045] px-4 py-3 text-sm shadow-[0_1px_2px_rgba(15,23,42,0.02)] sm:flex-row sm:items-center sm:justify-between">
              <p>
                <span className="font-semibold text-primary">Browser demo</span>
                <span className="ml-2 text-muted-foreground">
                  100 generated sales · changes stay in this browser · no database connection
                </span>
              </p>
              <Button variant="outline" size="sm" onClick={handleResetDemo} className="shrink-0">
                Reset demo data
              </Button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};

interface NavLinkItemProps {
  to: string;
  icon: ReactNode;
  label: string;
  onNavigate?: () => void;
}

const NavLinkItem = ({ to, icon, label, onNavigate }: NavLinkItemProps) => {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex h-10 items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-[background-color,color,transform] duration-150 ${
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_0_0_0_1px_rgba(15,118,110,0.04)]"
            : "text-sidebar-foreground/65 hover:text-sidebar-foreground hover:bg-sidebar-accent/55"
        }`
      }
    >
      {icon}
      <span>{label}</span>
    </NavLink>
  );
};

export default DashboardLayout;