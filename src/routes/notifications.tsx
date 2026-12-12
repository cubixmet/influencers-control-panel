import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Send } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { NotificationItem } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Review platform notifications and send announcements to creators and businesses.",
      },
      { property: "og:title", content: "Notifications — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Review platform notifications and send announcements.",
      },
    ],
  }),
  component: NotificationsPage,
});

const AUDIENCES = [
  "All influencers",
  "All businesses",
  "Pro influencers",
  "Premium influencers",
  "Business Pro",
  "Agency accounts",
];

function List({ items, loading }: { items: NotificationItem[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="panel divide-y divide-border/70">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={`nsk-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-72" />
            </div>
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
    );
  }
  if (items.length === 0)
    return <p className="panel p-6 text-center text-sm text-muted-foreground">Nothing here yet.</p>;
  return (
    <div className="panel divide-y divide-border/70">
      {items.map((n) => (
        <div
          key={n.id}
          className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{n.title}</p>
            <p className="line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
          </div>
          <span className="w-fit rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium">
            {n.audience}
          </span>
          <span className="num text-xs text-muted-foreground">{n.schedule}</span>
          <StatusBadge value={n.status} />
        </div>
      ))}
    </div>
  );
}

function NotificationsPage() {
  const [notifsList, setNotifsList] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<string>(AUDIENCES[0]!);
  const [schedule, setSchedule] = useState("");
  const [touched, setTouched] = useState<{ title?: boolean; message?: boolean }>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadNotifications = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getNotifications()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped: NotificationItem[] = list.map((n: any) => ({
          id: String(n.id),
          title: n.title,
          message: n.message,
          audience: n.audience || "All users",
          schedule: n.scheduled_at
            ? new Date(n.scheduled_at).toLocaleDateString()
            : n.created_at
              ? new Date(n.created_at).toLocaleDateString()
              : "Now",
          status: (n.status || "sent").toLowerCase() as NotificationItem["status"],
          kind: (n.kind || "system").toLowerCase() as NotificationItem["kind"],
        }));
        setNotifsList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load notifications";
        setError(msg);
        toast.error("Failed to load notifications", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const titleErr = touched.title && !title.trim() ? "Title is required" : null;
  const messageErr = touched.message && !message.trim() ? "Message is required" : null;
  const todayStr = new Date().toISOString().split("T")[0]!;

  const requestSend = () => {
    setTouched({ title: true, message: true });
    if (!title.trim() || !message.trim()) return;
    setConfirmOpen(true);
  };

  const send = async () => {
    try {
      await adminApi.createNotification({
        title: title.trim(),
        message: message.trim(),
        audience,
        kind: "SYSTEM",
        ...(schedule ? { scheduled_at: new Date(`${schedule}T09:00:00`).toISOString() } : {}),
      });
      saved(schedule ? "Announcement scheduled" : "Announcement sent", `${title} → ${audience}`);
      setTitle("");
      setMessage("");
      setSchedule("");
      setTouched({});
      loadNotifications();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("admin:notifications-updated"));
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Could not dispatch announcement";
      toast.error("Dispatch failed", { description: msg });
      throw err;
    }
  };

  const countKind = (kind: NotificationItem["kind"]) =>
    notifsList.filter((n) => n.kind === kind).length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Notifications"
        description="Everything the platform has sent, plus new announcements."
      />

      {error && (
        <div
          className="panel flex flex-wrap items-center justify-between gap-2 border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm"
          role="alert"
        >
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadNotifications}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[1fr_380px]">
        <Tabs defaultValue="all" className="min-w-0">
          <TabsList className="flex h-auto min-h-9 w-full flex-wrap justify-start">
            <TabsTrigger value="all">All ({notifsList.length})</TabsTrigger>
            <TabsTrigger value="system">System ({countKind("system")})</TabsTrigger>
            <TabsTrigger value="user">User ({countKind("user")})</TabsTrigger>
            <TabsTrigger value="campaign">Campaign ({countKind("campaign")})</TabsTrigger>
            <TabsTrigger value="verification">Verification ({countKind("verification")})</TabsTrigger>
          </TabsList>
          <TabsContent value="all" className="mt-3">
            <List items={notifsList} loading={loading} />
          </TabsContent>
          {(["system", "user", "campaign", "verification"] as const).map((k) => (
            <TabsContent key={k} value={k} className="mt-3">
              <List items={notifsList.filter((n) => n.kind === k)} loading={loading} />
            </TabsContent>
          ))}
        </Tabs>

        <div className="panel h-fit p-4">
          <h3 className="text-sm font-semibold">Send an announcement</h3>
          <p className="mb-3 text-xs text-muted-foreground">Delivered in-app and by email.</p>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ntitle">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ntitle"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, title: true }))}
                aria-invalid={Boolean(titleErr)}
                placeholder="Onam campaign season"
              />
              {titleErr && (
                <p className="text-xs text-destructive" role="alert">
                  {titleErr}
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="nmsg">
                Message <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="nmsg"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, message: true }))}
                aria-invalid={Boolean(messageErr)}
                placeholder="What do you want them to know?"
              />
              {messageErr && (
                <p className="text-xs text-destructive" role="alert">
                  {messageErr}
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="naudience">Audience</Label>
              <Select value={audience} onValueChange={setAudience}>
                <SelectTrigger id="naudience">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AUDIENCES.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="nsched">Schedule (optional)</Label>
              <Input
                id="nsched"
                type="date"
                min={todayStr}
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground">
                Scheduled broadcasts deliver at 09:00 local time.
              </p>
            </div>
            <Button
              type="button"
              disabled={!title.trim() || !message.trim()}
              onClick={requestSend}
              className="gap-1.5"
            >
              <Send className="size-4" />{" "}
              {schedule ? "Schedule announcement" : "Send now"}
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={schedule ? "Schedule mass broadcast?" : "Send mass broadcast now?"}
        description={`"${title.trim()}" will be delivered in-app and by email to ${audience}${schedule ? ` on ${schedule} at 09:00` : " immediately"}.`}
        confirmLabel={schedule ? "Schedule broadcast" : "Send broadcast"}
        destructive={false}
        onConfirm={send}
      />
    </div>
  );
}
