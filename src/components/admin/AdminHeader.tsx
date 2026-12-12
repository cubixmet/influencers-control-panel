import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  ChevronDown,
  Plus,
  Share2,
  Tags,
  TrendingUp,
  UserPlus,
  Building2,
  BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";
import { clearSession, getSession, type StaffSession } from "@/lib/auth";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { GlobalSearch } from "@/components/admin/GlobalSearch";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { authService } from "@/lib/auth-service";
import { adminApi } from "@/lib/admin-api";
import type { NotificationItem } from "@/data/types";

const QUICK_ACTIONS = [
  { label: "Add Influencer", icon: UserPlus, to: "/influencers" },
  { label: "Add Business", icon: Building2, to: "/businesses" },
  { label: "Add Category", icon: Tags, to: "/categories" },
  { label: "Add Social Platform", icon: Share2, to: "/social-platforms" },
  { label: "Review Requests", icon: BadgeCheck, to: "/verification" },
  { label: "View Reports", icon: TrendingUp, to: "/reports" },
] as const;

export const ADMIN_NOTIFICATIONS_UPDATED_EVENT = "admin:notifications-updated";
export const ADMIN_SESSION_UPDATED_EVENT = "admin:session-updated";

function getSeenStorageKey(email?: string): string {
  return `ic_admin_seen_notifs:${(email || "staff").toLowerCase()}`;
}

function readSeenIds(email?: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(getSeenStorageKey(email));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

export function AdminHeader() {
  const navigate = useNavigate();
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [session, setSessionState] = useState<StaffSession | null>(() => getSession());
  const [seenVersion, setSeenVersion] = useState(0);
  const lastFetchRef = useRef(0);

  const loadHeaderData = useCallback(() => {
    lastFetchRef.current = Date.now();
    let active = true;
    authService
      .fetchCurrentUser()
      .then((me) => {
        if (active && me) setSessionState(me);
      })
      .catch(() => {});
    adminApi
      .getNotifications()
      .then((res: any) => {
        if (!active) return;
        const list = res?.results || (Array.isArray(res) ? res : []);
        setNotifs(
          list.map((n: any) => ({
            id: String(n.id),
            title: n.title,
            message: n.message,
            audience: n.audience || "All users",
            schedule: n.created_at ? new Date(n.created_at).toLocaleDateString() : "Recent",
            status: (n.status || "sent").toLowerCase() as NotificationItem["status"],
            kind: (n.kind || "system").toLowerCase() as NotificationItem["kind"],
            is_read: Boolean(n.is_read),
          })),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const cancelInitial = loadHeaderData();
    const onRefresh = () => {
      loadHeaderData();
    };
    const onFocusRefresh = () => {
      if (Date.now() - lastFetchRef.current < 5000) return;
      loadHeaderData();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        onFocusRefresh();
      }
    };
    window.addEventListener(ADMIN_NOTIFICATIONS_UPDATED_EVENT, onRefresh);
    window.addEventListener(ADMIN_SESSION_UPDATED_EVENT, onRefresh);
    window.addEventListener("focus", onFocusRefresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelInitial();
      window.removeEventListener(ADMIN_NOTIFICATIONS_UPDATED_EVENT, onRefresh);
      window.removeEventListener(ADMIN_SESSION_UPDATED_EVENT, onRefresh);
      window.removeEventListener("focus", onFocusRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadHeaderData]);

  const displayName = session?.name || session?.email || "";
  const displayRole = session?.role || "";
  const displayEmail = session?.email || "";

  const seenIds = useMemo(
    () => readSeenIds(displayEmail),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayEmail, seenVersion],
  );

  const unread = notifs.filter(
    (n) => n.status !== "draft" && !n.is_read && !seenIds.has(n.id),
  ).length;

  const markAllRead = () => {
    if (typeof window === "undefined") return;
    const next = new Set(seenIds);
    notifs.forEach((n) => next.add(n.id));
    localStorage.setItem(getSeenStorageKey(displayEmail), JSON.stringify(Array.from(next)));
    setSeenVersion((v) => v + 1);
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full min-w-0 items-center gap-1.5 sm:gap-2 border-b border-border bg-card/90 px-2 sm:px-4 backdrop-blur-sm">
      <SidebarTrigger className="size-9 shrink-0 sm:size-10 md:size-7" aria-label="Open menu" />

      <div className="min-w-0 flex-1 md:max-w-80">
        <GlobalSearch />
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="hidden gap-1.5 sm:flex">
              <Plus className="size-4" /> Quick actions
              <ChevronDown className="size-3.5 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Quick actions</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {QUICK_ACTIONS.map((a) => (
              <DropdownMenuItem key={a.label} asChild>
                <Link to={a.to}>
                  <a.icon className="size-4" /> {a.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative size-9 shrink-0 sm:size-10"
              aria-label="Notifications"
            >
              <Bell className="size-4 sm:size-4.5" />
              {unread > 0 && (
                <span className="num absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground">
                  {unread}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[min(20rem,calc(100vw-1rem))] p-0">
            <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
              <p className="text-sm font-semibold">Notifications</p>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifs.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  No notifications yet
                </div>
              ) : (
                notifs.slice(0, 5).map((n) => {
                  const isUnread = n.status !== "draft" && !n.is_read && !seenIds.has(n.id);
                  return (
                    <div
                      key={n.id}
                      className="border-b border-border/70 px-3 py-2.5 last:border-0"
                    >
                      <div className="flex items-center gap-1.5">
                        {isUnread && <span className="size-1.5 shrink-0 rounded-full bg-primary" />}
                        <p className="text-sm font-medium">{n.title}</p>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                      <p className="num mt-1 text-[11px] text-muted-foreground">
                        {n.audience} · {n.schedule}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
            <div className="p-2">
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link to="/notifications">Open notification centre</Link>
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex shrink-0 items-center gap-1.5 rounded-lg p-1 sm:px-1.5 sm:py-1 transition-colors hover:bg-muted"
            >
              <UserAvatar name={displayName || "S"} size={28} />
              <span className="hidden text-left leading-tight lg:block">
                <span className="block text-xs font-semibold">{displayName}</span>
                <span className="block text-[11px] text-muted-foreground">{displayRole}</span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel>{displayEmail || "Signed in"}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/settings">Platform settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/roles">Roles &amp; permissions</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/audit-logs">Audit logs</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={async () => {
                await authService.LogOut();
                clearSession();
                toast.success("Signed out");
                void navigate({ to: "/login", replace: true });
              }}
            >
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
