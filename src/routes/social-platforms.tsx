import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { compact } from "@/data/mock";
import type { PlatformRequest, SocialPlatform } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/social-platforms")({
  head: () => ({
    meta: [
      { title: "Social Platforms — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Enable, configure and expand the social networks creators can connect to Influencers.com.",
      },
      { property: "og:title", content: "Social Platforms — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Enable, configure and expand supported social networks.",
      },
    ],
  }),
  component: SocialPlatformsPage,
});

function SocialPlatformsPage() {
  const [platformsList, setPlatformsList] = useState<SocialPlatform[]>([]);
  const [requestsList, setRequestsList] = useState<PlatformRequest[]>([]);

  // Configure platform state
  const [configure, setConfigure] = useState<SocialPlatform | null>(null);
  const [cfgName, setCfgName] = useState("");
  const [cfgColor, setCfgColor] = useState("#4F46E5");
  const [cfgOAuth, setCfgOAuth] = useState(false);
  const [cfgApi, setCfgApi] = useState(false);
  const [cfgActive, setCfgActive] = useState(true);
  const [cfgSaving, setCfgSaving] = useState(false);

  // Approve request state
  const [approve, setApprove] = useState<PlatformRequest | null>(null);
  const [appName, setAppName] = useState("");
  const [appColor, setAppColor] = useState("#6366f1");
  const [appOAuth, setAppOAuth] = useState(false);
  const [appApi, setAppApi] = useState(false);
  const [appSaving, setAppSaving] = useState(false);

  // Add platform state
  const [addPlatformOpen, setAddPlatformOpen] = useState(false);
  const [newPlatformName, setNewPlatformName] = useState("");
  const [newPlatformColor, setNewPlatformColor] = useState("#4F46E5");
  const [newPlatformOAuth, setNewPlatformOAuth] = useState(false);
  const [newPlatformApi, setNewPlatformApi] = useState(false);
  const [addLoading, setAddLoading] = useState(false);

  const openConfigure = (p: SocialPlatform) => {
    setConfigure(p);
    setCfgName(p.name);
    setCfgColor(p.color || "#4F46E5");
    setCfgOAuth(p.oauth);
    setCfgApi(p.api);
    setCfgActive(p.status === "active");
  };

  const openApprove = (r: PlatformRequest) => {
    setApprove(r);
    setAppName(r.platform);
    setAppColor("#6366f1");
    setAppOAuth(false);
    setAppApi(false);
  };

  const loadData = useCallback(() => {
    Promise.allSettled([adminApi.getSocialPlatforms(), adminApi.getPlatformRequests()]).then(
      ([pRes, rRes]) => {
        if (pRes.status === "fulfilled") {
          const val = pRes.value?.results || (Array.isArray(pRes.value) ? pRes.value : []);
          const mapped: SocialPlatform[] = val.map((p: any) => ({
            id: String(p.id || p.code || p.name.toLowerCase()),
            name: p.name,
            icon: p.icon_name || "",
            color: p.color_code || p.color || "#4F46E5",
            status: (p.is_active === false
              ? "inactive"
              : (p.status || "active").toLowerCase()) as SocialPlatform["status"],
            oauth: Boolean(p.supports_oauth ?? p.oauth_enabled ?? p.oauth ?? false),
            api: Boolean(p.supports_api ?? p.api_enabled ?? p.api ?? false),
            activeCreators: p.active_creators_count || p.activeCreators || 0,
            created: p.created_at ? new Date(p.created_at).toLocaleDateString() : "—",
          }));
          setPlatformsList(mapped);
        } else {
          toast.error("Failed to load social platforms");
        }
        if (rRes.status === "fulfilled") {
          const val = rRes.value?.results || (Array.isArray(rRes.value) ? rRes.value : []);
          const mappedReq: PlatformRequest[] = val.map((r: any) => ({
            id: String(r.id),
            platform: r.platform_name || r.platform || "",
            requestedBy: r.requested_by_email || r.requester_name || r.requestedBy || "Creator",
            profileUrl: r.profile_url || r.profileUrl || "—",
            date: r.created_at ? new Date(r.created_at).toLocaleDateString() : "—",
            status: (r.status || "pending").toLowerCase() as PlatformRequest["status"],
            note: r.note || "",
          }));
          setRequestsList(mappedReq);
        } else {
          toast.error("Failed to load platform requests");
        }
      },
    );
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const platformColumns: Column<SocialPlatform>[] = [
    {
      key: "name",
      header: "Platform",
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <span
            className="grid size-8 place-items-center rounded-lg text-[11px] font-bold text-white"
            style={{ background: r.color }}
          >
            {r.name.slice(0, 2)}
          </span>
          <div>
            <p className="text-sm font-medium">{r.name}</p>
            <p className="num text-xs text-muted-foreground">{r.id}</p>
          </div>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "oauth",
      header: "OAuth",
      cell: (r) => <StatusBadge value={r.oauth ? "active" : "inactive"} />,
    },
    {
      key: "api",
      header: "API",
      cell: (r) => <StatusBadge value={r.api ? "active" : "inactive"} />,
    },
    {
      key: "creators",
      header: "Active creators",
      cell: (r) => <span className="num text-sm font-semibold">{compact(r.activeCreators)}</span>,
    },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
  ];

  const requestColumns: Column<PlatformRequest>[] = [
    {
      key: "platform",
      header: "Requested platform",
      cell: (r) => <span className="text-sm font-medium">{r.platform}</span>,
    },
    {
      key: "by",
      header: "Requested by",
      cell: (r) => <span className="text-xs">{r.requestedBy}</span>,
    },
    {
      key: "url",
      header: "Profile URL",
      cell: (r) => <span className="num text-xs text-primary">{r.profileUrl}</span>,
    },
    {
      key: "date",
      header: "Request date",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.date}</span>,
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
  ];

  const requestFilters: FilterDef<PlatformRequest>[] = [
    {
      key: "status",
      label: "Status",
      options: ["pending", "approved", "rejected"],
      match: (r, v) => r.status === v,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Social platforms"
        description="Centralised control of every network creators can connect."
        actions={
          <Button size="sm" onClick={() => setAddPlatformOpen(true)}>
            <Plus className="size-4" /> Add Social Platform
          </Button>
        }
      />

      <Tabs defaultValue="platforms">
        <TabsList>
          <TabsTrigger value="platforms">Platforms</TabsTrigger>
          <TabsTrigger value="requests">
            Requests
            <span className="num ml-1.5 rounded-full bg-warning/25 px-1.5 text-[10px] font-bold text-warning-foreground">
              {requestsList.filter((r) => r.status === "pending").length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="platforms" className="mt-3">
          <div className="w-full overflow-x-auto">
            <DataTable
              rows={platformsList}
              columns={platformColumns}
              getId={(r) => r.id}
              pageSize={10}
              searchPlaceholder="Search platform…"
              search={(r, t) => r.name.toLowerCase().includes(t)}
              filters={[
                {
                  key: "status",
                  label: "Status",
                  options: ["active", "inactive"],
                  match: (r, v) => r.status === v,
                },
                {
                  key: "oauth",
                  label: "OAuth",
                  options: ["supported", "not supported"],
                  match: (r, v) => (v === "supported" ? r.oauth : !r.oauth),
                },
              ]}
              mobileCard={(r) => (
                <>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid size-8 place-items-center rounded-lg text-[11px] font-bold text-white"
                      style={{ background: r.color }}
                    >
                      {r.name.slice(0, 2)}
                    </span>
                    <p className="text-sm font-semibold">{r.name}</p>
                    <StatusBadge value={r.status} className="ml-auto" />
                  </div>
                  <p className="num mt-2 text-xs text-muted-foreground">
                    {compact(r.activeCreators)} creators · OAuth {r.oauth ? "yes" : "no"} · API{" "}
                    {r.api ? "yes" : "no"}
                  </p>
                </>
              )}
              rowAction={(r) => (
                <ActionMenu
                  items={[
                    { label: "Configure", onSelect: () => openConfigure(r) },
                    {
                      label: r.status === "active" ? "Disable" : "Enable",
                      onSelect: async () => {
                        const newStatus = r.status === "active" ? "inactive" : "active";
                        try {
                          await adminApi.updateSocialPlatform(r.id, {
                            is_active: newStatus === "active",
                          });
                          setPlatformsList((all) =>
                            all.map((p) => (p.id === r.id ? { ...p, status: newStatus } : p)),
                          );
                          saved(
                            newStatus === "active" ? "Platform enabled" : "Platform disabled",
                            r.name,
                          );
                        } catch (err: any) {
                          toast.error("Failed to update platform", {
                            description: err?.response?.data?.detail || err?.message,
                          });
                        }
                      },
                    },
                  ]}
                />
              )}
            />
          </div>
        </TabsContent>

        <TabsContent value="requests" className="mt-3">
          <p className="mb-3 text-sm text-muted-foreground">
            Creators can request networks we don't support yet. Approving one creates a new platform
            without touching the creator architecture.
          </p>
          <div className="w-full overflow-x-auto">
            <DataTable
              rows={requestsList}
              columns={requestColumns}
              filters={requestFilters}
              getId={(r) => r.id}
              searchPlaceholder="Search request…"
              search={(r, t) =>
                r.platform.toLowerCase().includes(t) || r.requestedBy.toLowerCase().includes(t)
              }
              mobileCard={(r) => (
                <>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">{r.platform}</p>
                    <StatusBadge value={r.status} className="ml-auto" />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{r.requestedBy}</p>
                  <p className="num truncate text-xs text-primary">{r.profileUrl}</p>
                </>
              )}
              rowAction={(r) => (
                <ActionMenu
                  items={[
                    { label: "Approve", onSelect: () => openApprove(r) },
                    {
                      label: "Reject",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: async () => {
                        try {
                          await adminApi.reviewPlatformRequest(r.id, { status: "REJECTED" });
                          setRequestsList((all) =>
                            all.map((x) => (x.id === r.id ? { ...x, status: "rejected" } : x)),
                          );
                          saved("Request rejected", r.platform);
                        } catch (err: any) {
                          toast.error("Failed to reject request", {
                            description: err?.response?.data?.detail || err?.message,
                          });
                        }
                      },
                    },
                  ]}
                />
              )}
            />
          </div>
        </TabsContent>
      </Tabs>

      {/* Configure platform */}
      <Dialog open={Boolean(configure)} onOpenChange={(o) => !o && setConfigure(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="size-4" /> Configure {configure?.name}
            </DialogTitle>
            <DialogDescription>
              Connection settings used by the creator and business apps.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cfg-name">Platform name</Label>
              <Input id="cfg-name" value={cfgName} onChange={(e) => setCfgName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cfg-color">Brand Hex Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={cfgColor}
                  onChange={(e) => setCfgColor(e.target.value)}
                  className="size-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  id="cfg-color"
                  value={cfgColor}
                  onChange={(e) => setCfgColor(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm">Enable OAuth login</span>
              <Switch checked={cfgOAuth} onCheckedChange={setCfgOAuth} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm">Sync follower metrics via API</span>
              <Switch checked={cfgApi} onCheckedChange={setCfgApi} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm">Platform active</span>
              <Switch checked={cfgActive} onCheckedChange={setCfgActive} />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={cfgSaving || !cfgName.trim()}
              onClick={async () => {
                if (!configure) return;
                setCfgSaving(true);
                try {
                  await adminApi.updateSocialPlatform(configure.id, {
                    name: cfgName.trim(),
                    color_code: cfgColor,
                    supports_oauth: cfgOAuth,
                    supports_api: cfgApi,
                    is_active: cfgActive,
                  });
                  saved("Platform configuration saved", cfgName.trim());
                  setConfigure(null);
                  loadData();
                } catch (err: any) {
                  toast.error("Failed to save configuration", {
                    description: err?.response?.data?.detail || err?.message,
                  });
                } finally {
                  setCfgSaving(false);
                }
              }}
            >
              {cfgSaving ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve request → create platform */}
      <Dialog open={Boolean(approve)} onOpenChange={(o) => !o && setApprove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve &amp; create {approve?.platform}</DialogTitle>
            <DialogDescription>
              Requested by {approve?.requestedBy}. Creating the platform makes it available to every
              creator immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="pname">Platform name</Label>
              <Input id="pname" value={appName} onChange={(e) => setAppName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pcolor">Brand Hex Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={appColor}
                  onChange={(e) => setAppColor(e.target.value)}
                  className="size-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  id="pcolor"
                  value={appColor}
                  onChange={(e) => setAppColor(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm">OAuth available</span>
              <Switch checked={appOAuth} onCheckedChange={setAppOAuth} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="text-sm">Metrics API available</span>
              <Switch checked={appApi} onCheckedChange={setAppApi} />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={appSaving || !appName.trim()}
              onClick={async () => {
                if (!approve) return;
                setAppSaving(true);
                try {
                  await adminApi.reviewPlatformRequest(approve.id, { status: "APPROVED" });
                  const platformsRes = await adminApi.getSocialPlatforms();
                  const existingRows =
                    platformsRes?.results || (Array.isArray(platformsRes) ? platformsRes : []);
                  const matched = existingRows.find(
                    (p: any) => p.name?.toLowerCase() === approve.platform.toLowerCase(),
                  );
                  if (matched?.id) {
                    await adminApi.updateSocialPlatform(String(matched.id), {
                      name: appName.trim(),
                      color_code: appColor,
                      supports_oauth: appOAuth,
                      supports_api: appApi,
                      is_active: true,
                    });
                  } else {
                    await adminApi.createSocialPlatform({
                      name: appName.trim(),
                      color_code: appColor,
                      supports_oauth: appOAuth,
                      supports_api: appApi,
                    });
                  }
                  saved("Platform approved and created", appName.trim());
                  setApprove(null);
                  loadData();
                } catch (err: any) {
                  toast.error("Failed to approve", {
                    description:
                      err?.response?.data?.detail || err?.message || "Could not approve request",
                  });
                } finally {
                  setAppSaving(false);
                }
              }}
            >
              {appSaving ? "Approving..." : "Approve and create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Social Platform Dialog */}
      <Dialog open={addPlatformOpen} onOpenChange={setAddPlatformOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Social Platform</DialogTitle>
            <DialogDescription>
              Register a new platform that creators and brands can connect to their accounts.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="new-pname">Platform Name</Label>
              <Input
                id="new-pname"
                value={newPlatformName}
                onChange={(e) => setNewPlatformName(e.target.value)}
                placeholder="e.g. Threads, Bluesky, Snapchat"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-pcolor">Brand Hex Color</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newPlatformColor}
                  onChange={(e) => setNewPlatformColor(e.target.value)}
                  className="size-9 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
                <Input
                  id="new-pcolor"
                  value={newPlatformColor}
                  onChange={(e) => setNewPlatformColor(e.target.value)}
                  placeholder="#4F46E5"
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <div>
                <p className="text-sm font-medium">OAuth Integration</p>
                <p className="text-xs text-muted-foreground">
                  Support automated OAuth token connection
                </p>
              </div>
              <Switch checked={newPlatformOAuth} onCheckedChange={setNewPlatformOAuth} />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Metrics API Sync</p>
                <p className="text-xs text-muted-foreground">
                  Sync live follower counts and engagement
                </p>
              </div>
              <Switch checked={newPlatformApi} onCheckedChange={setNewPlatformApi} />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={addLoading}
              onClick={async () => {
                if (!newPlatformName.trim()) {
                  toast.error("Platform name is required.");
                  return;
                }
                setAddLoading(true);
                try {
                  await adminApi.createSocialPlatform({
                    name: newPlatformName.trim(),
                    color_code: newPlatformColor || "#4F46E5",
                    supports_oauth: newPlatformOAuth,
                    supports_api: newPlatformApi,
                  });
                  saved("Platform created", newPlatformName.trim());
                  setAddPlatformOpen(false);
                  setNewPlatformName("");
                  setNewPlatformColor("#4F46E5");
                  setNewPlatformOAuth(false);
                  setNewPlatformApi(false);
                  loadData();
                } catch (err: any) {
                  const msg =
                    err?.response?.data?.detail ||
                    err?.response?.data?.name?.[0] ||
                    "Failed to create platform";
                  toast.error("Create failed", { description: msg });
                } finally {
                  setAddLoading(false);
                }
              }}
            >
              {addLoading ? "Creating..." : "Create platform"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
