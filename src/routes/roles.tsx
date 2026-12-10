import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { FormDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/roles")({
  head: () => ({
    meta: [
      { title: "Roles & Permissions — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Admin roles and the permission matrix that governs staff access.",
      },
      { property: "og:title", content: "Roles & Permissions — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Admin roles and the permission matrix governing staff access.",
      },
    ],
  }),
  component: RolesPage,
});

const TONE: Record<string, string> = {
  Full: "bg-success/12 text-success",
  Manage: "bg-info/10 text-info",
  Moderate: "bg-accent text-accent-foreground",
  Limited: "bg-warning/18 text-warning-foreground",
  View: "bg-muted text-muted-foreground",
  None: "bg-destructive/8 text-destructive",
};

interface RolePermissionItem {
  id: string;
  module: string;
  access_level: string;
}

interface RoleTemplate {
  id: string;
  name: string;
  slug: string;
  description?: string;
  permissions: RolePermissionItem[];
}

type Staff = {
  id: string;
  name: string;
  email: string;
  role: string;
  roleTemplateId: string;
  lastActive: string;
  active: boolean;
};

type PendingInvite = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
};

function formatLevel(raw?: string): string {
  if (!raw) return "None";
  const lower = raw.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function formatModule(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function RolesPage() {
  const [roleTemplates, setRoleTemplates] = useState<RoleTemplate[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [templatesRes, staffRes, invitesRes] = await Promise.allSettled([
        adminApi.getRoleTemplates(),
        adminApi.getStaff(),
        adminApi.getStaffInvitations(),
      ]);

      if (templatesRes.status === "fulfilled") {
        const list = Array.isArray(templatesRes.value)
          ? templatesRes.value
          : templatesRes.value?.results || [];
        setRoleTemplates(
          list.map((t: any) => ({
            id: String(t.id),
            name: t.name,
            slug: t.slug || "",
            description: t.description || "",
            permissions: Array.isArray(t.permissions) ? t.permissions : [],
          })),
        );
      }

      if (staffRes.status === "fulfilled") {
        const list =
          staffRes.value?.results || (Array.isArray(staffRes.value) ? staffRes.value : []);
        const mapped: Staff[] = list.map((s: any) => {
          const userObj = s.user || {};
          const roleObj = s.role_template || {};
          const fullName = [userObj.first_name, userObj.last_name].filter(Boolean).join(" ");
          return {
            id: String(s.id),
            name: fullName || userObj.email || s.name || s.email,
            email: userObj.email || s.email,
            role: roleObj.name || s.role_name || s.role || "Admin",
            roleTemplateId: roleObj.id ? String(roleObj.id) : "",
            lastActive: userObj.last_login
              ? new Date(userObj.last_login).toLocaleDateString()
              : s.last_active_at
                ? new Date(s.last_active_at).toLocaleDateString()
                : "Never",
            active: Boolean(s.is_active ?? true),
          };
        });
        setStaff(mapped);
      }

      if (invitesRes.status === "fulfilled") {
        const list = Array.isArray(invitesRes.value)
          ? invitesRes.value
          : invitesRes.value?.results || [];
        const pending = list
          .filter((inv: any) => !inv.is_accepted)
          .map((inv: any) => ({
            id: String(inv.id),
            email: inv.email,
            role: inv.role_name || "Admin",
            expiresAt: inv.expires_at ? new Date(inv.expires_at).toLocaleDateString() : "7 days",
          }));
        setPendingInvites(pending);
      }
    } catch (err: any) {
      toast.error("Failed to load roles & staff", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const modules = useMemo(() => {
    const seen = new Set<string>();
    for (const rt of roleTemplates) {
      for (const perm of rt.permissions) {
        if (perm.module) seen.add(perm.module);
      }
    }
    return Array.from(seen);
  }, [roleTemplates]);

  const roleOptions = useMemo(
    () => roleTemplates.map((rt) => ({ value: rt.id, label: rt.name })),
    [roleTemplates],
  );

  const defaultRoleId = useMemo(() => {
    const support = roleTemplates.find((rt) => rt.name.toLowerCase().includes("support"));
    return support?.id ?? roleTemplates[0]?.id ?? "";
  }, [roleTemplates]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Roles & permissions"
        description="Who can do what inside the SaaS Manager."
        actions={
          <Button size="sm" disabled={roleOptions.length === 0} onClick={() => setInviting(true)}>
            <UserPlus className="size-4" /> Invite admin
          </Button>
        }
      />

      <div className="panel overflow-x-auto">
        {roleTemplates.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            Loading role templates and permission matrix...
          </div>
        ) : (
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="sticky left-0 bg-muted/50 px-3 py-2.5">Permission</th>
                {roleTemplates.map((rt) => (
                  <th key={rt.id} className="px-3 py-2.5 text-center">
                    {rt.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((mod) => (
                <tr key={mod} className="border-b border-border/70 last:border-0">
                  <td className="sticky left-0 bg-card px-3 py-2.5 text-sm font-medium">
                    {formatModule(mod)}
                  </td>
                  {roleTemplates.map((rt) => {
                    const perm = rt.permissions.find((p) => p.module === mod);
                    const level = formatLevel(perm?.access_level);
                    return (
                      <td key={rt.id} className="px-3 py-2.5 text-center">
                        <span
                          className={cn(
                            "inline-block min-w-16 rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            TONE[level] ?? TONE["None"],
                          )}
                        >
                          {level}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold">Admin team ({staff.length})</h3>
        </div>
        <div className="divide-y divide-border/70">
          {staff.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No staff members found.
            </div>
          ) : (
            staff.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                <UserAvatar name={s.name} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{s.name}</p>
                  <p className="num truncate text-xs text-muted-foreground">{s.email}</p>
                </div>
                <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold">
                  {s.role}
                </span>
                {!s.active && (
                  <span className="text-[11px] font-semibold text-destructive">Inactive</span>
                )}
                <span className="hidden text-xs text-muted-foreground sm:block">
                  Last active: {s.lastActive}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 px-3 text-xs"
                  onClick={() => setEditing(s)}
                >
                  Edit
                </Button>
              </div>
            ))
          )}
        </div>
      </div>

      {pendingInvites.length > 0 && (
        <div className="panel">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-warning">
              Pending Invitations ({pendingInvites.length})
            </h3>
          </div>
          <div className="divide-y divide-border/70">
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="grid size-8 place-items-center rounded-full bg-warning/10 text-xs font-bold text-warning">
                  @
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{inv.email}</p>
                  <p className="num truncate text-xs text-muted-foreground">
                    Expires: {inv.expiresAt}
                  </p>
                </div>
                <span className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">
                  Pending ({inv.role})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormDialog
        open={inviting}
        onOpenChange={setInviting}
        title="Invite admin staff"
        description="They receive an email link to set a password and enrol in two-factor authentication."
        fields={[
          { name: "name", label: "Staff full name", required: true },
          {
            name: "email",
            label: "Corporate email",
            type: "email",
            placeholder: "name@influencers.com",
            required: true,
          },
          {
            name: "role",
            label: "Role template",
            type: "select",
            options: roleOptions,
            required: true,
          },
        ]}
        initial={{ role: defaultRoleId }}
        submitLabel="Send invite"
        onSubmit={async (v) => {
          const fullName = String(v["name"] || "").trim();
          const parts = fullName.split(/\s+/);
          try {
            await adminApi.inviteStaff({
              email: String(v["email"]).trim(),
              role_template_id: String(v["role"]),
              first_name: parts[0] || "",
              last_name: parts.slice(1).join(" "),
            });
            saved("Invite sent", String(v["email"]));
            setInviting(false);
            void loadData();
          } catch (err: any) {
            const msg =
              err?.response?.data?.detail || err?.message || "Failed to invite staff member";
            toast.error("Invite failed", { description: msg });
          }
        }}
      />
      <FormDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        title={`Edit ${editing?.name ?? "admin"}`}
        fields={[
          {
            name: "role",
            label: "Assigned role",
            type: "select",
            options: roleOptions,
            required: true,
          },
          { name: "active", label: "Account active", type: "switch" },
        ]}
        initial={
          editing
            ? {
                role: editing.roleTemplateId || defaultRoleId,
                active: editing.active,
              }
            : {}
        }
        onSubmit={async (v) => {
          if (!editing) return;
          try {
            await adminApi.updateStaff(editing.id, {
              role_template_id: String(v["role"]),
              is_active: Boolean(v["active"]),
            });
            saved("Admin updated", editing.name);
            setEditing(null);
            void loadData();
          } catch (err: any) {
            toast.error("Failed to update staff member", {
              description: err?.response?.data?.detail || err?.message,
            });
          }
        }}
      />
    </div>
  );
}
