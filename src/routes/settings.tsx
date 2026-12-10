import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Building2,
  CreditCard,
  Globe,
  KeyRound,
  Link2,
  Mail,
  Palette,
  Settings2,
  Share2,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin-api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Platform Settings — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Configure branding, email, marketplace, websites, domains and security for the platform.",
      },
      { property: "og:title", content: "Platform Settings — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Configure branding, email, marketplace, websites, domains and security.",
      },
    ],
  }),
  component: SettingsPage,
});

interface BackendSetting {
  id: string;
  section: string;
  key: string;
  value_json: unknown;
  description: string;
  updated_at?: string;
}

const KNOWN_SECTIONS: { id: string; label: string; icon: typeof Settings2 }[] = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "branding", label: "Branding", icon: Palette },
  { id: "email", label: "Email", icon: Mail },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "authentication", label: "Authentication", icon: KeyRound },
  { id: "marketplace", label: "Marketplace", icon: Store },
  { id: "influencer", label: "Influencer settings", icon: Users },
  { id: "business", label: "Business settings", icon: Building2 },
  { id: "website", label: "Website settings", icon: Globe },
  { id: "domain", label: "Domain settings", icon: Link2 },
  { id: "social", label: "Social platforms", icon: Share2 },
  { id: "subscription", label: "Subscription", icon: CreditCard },
  { id: "security", label: "Security", icon: ShieldCheck },
];

function formatKeyLabel(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function serializeDraftValue(val: unknown): string | boolean {
  if (typeof val === "boolean") return val;
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number") return String(val);
  return JSON.stringify(val, null, 2);
}

function parseDraftValue(draft: string | boolean, original: unknown): unknown {
  if (typeof original === "boolean" || typeof draft === "boolean") {
    return Boolean(draft);
  }
  const str = String(draft);
  if (typeof original === "number") {
    const num = Number(str);
    if (Number.isNaN(num)) {
      throw new Error(`Expected a numeric value, got "${str}"`);
    }
    return num;
  }
  if (typeof original === "object" && original !== null) {
    return JSON.parse(str);
  }
  return str;
}

function SettingsPage() {
  const [settingsList, setSettingsList] = useState<BackendSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string | boolean>>({});
  const [active, setActive] = useState<string>(KNOWN_SECTIONS[0]!.id);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await adminApi.getSettings();
      const rows: BackendSetting[] = Array.isArray(res) ? res : (res?.results ?? []);
      setSettingsList(rows);
      const initialDrafts: Record<string, string | boolean> = {};
      for (const item of rows) {
        initialDrafts[item.key] = serializeDraftValue(item.value_json);
      }
      setDrafts(initialDrafts);
      if (rows.length > 0 && !rows.some((r) => r.section.toLowerCase() === active)) {
        const firstSection = rows[0]!.section.toLowerCase();
        setActive(firstSection);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail || err?.message || "Could not load platform settings.";
      setLoadError(msg);
      toast.error("Failed to load settings", { description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const navSections = useMemo(() => {
    const knownIds = new Set(KNOWN_SECTIONS.map((s) => s.id));
    const extraSections = Array.from(
      new Set(settingsList.map((s) => s.section.toLowerCase()).filter((sec) => !knownIds.has(sec))),
    ).map((id) => ({
      id,
      label: formatKeyLabel(id),
      icon: Settings2,
    }));
    return [...KNOWN_SECTIONS, ...extraSections];
  }, [settingsList]);

  const currentSection = navSections.find((s) => s.id === active) ?? navSections[0]!;
  const sectionSettings = settingsList.filter((s) => s.section.toLowerCase() === active);

  const isModified = (s: BackendSetting) => drafts[s.key] !== serializeDraftValue(s.value_json);
  const hasChanges = sectionSettings.some(isModified);
  const hasAnyChanges = settingsList.some(isModified);

  const jsonErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    for (const s of sectionSettings) {
      if (typeof s.value_json === "object" && s.value_json !== null) {
        try {
          JSON.parse(String(drafts[s.key] ?? ""));
        } catch {
          errs[s.key] = "Invalid JSON syntax";
        }
      }
    }
    return errs;
  }, [sectionSettings, drafts]);
  const hasJsonErrors = Object.keys(jsonErrors).length > 0;

  useEffect(() => {
    if (!hasAnyChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasAnyChanges]);

  const handleSave = async () => {
    const modified = sectionSettings.filter(
      (s) => drafts[s.key] !== serializeDraftValue(s.value_json),
    );
    if (modified.length === 0) {
      toast.info("No changes to save");
      return;
    }

    setSaving(true);
    try {
      const updatedItems = await Promise.all(
        modified.map(async (item) => {
          const parsed = parseDraftValue(drafts[item.key] ?? "", item.value_json);
          return (await adminApi.updateSetting(item.key, {
            value_json: parsed,
          })) as BackendSetting;
        }),
      );

      setSettingsList((prev) => prev.map((s) => updatedItems.find((u) => u.key === s.key) ?? s));
      saved("Settings saved", currentSection.label);
    } catch (err: any) {
      toast.error("Failed to save settings", {
        description:
          err?.response?.data?.detail || err?.message || "Invalid value or server error.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const s of sectionSettings) {
        next[s.key] = serializeDraftValue(s.value_json);
      }
      return next;
    });
    toast.info("Changes discarded", { description: currentSection.label });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Platform settings"
        description="Configuration for every surface of the Influencers.com ecosystem."
      />

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <span>{loadError}</span>
          <Button variant="outline" size="sm" onClick={() => void loadSettings()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-[236px_1fr]">
        <nav
          aria-label="Settings sections"
          className="panel flex min-w-0 gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible"
        >
          {navSections.map((s) => {
            const sectionItems = settingsList.filter(
              (item) => item.section.toLowerCase() === s.id,
            );
            const count = sectionItems.length;
            const dirty = sectionItems.some(isModified);
            return (
              <button
                key={s.id}
                type="button"
                aria-current={s.id === active ? "page" : undefined}
                onClick={() => setActive(s.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                  s.id === active
                    ? "bg-primary/10 font-semibold text-primary"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                <s.icon className="size-4 shrink-0" />
                <span className="flex-1 whitespace-nowrap">{s.label}</span>
                {dirty && (
                  <span
                    className="size-2 shrink-0 rounded-full bg-warning"
                    title="Unsaved changes"
                    aria-label="Unsaved changes"
                  />
                )}
                {count > 0 && (
                  <span className="num text-[11px] text-muted-foreground">{count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="panel min-w-0 p-4">
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-border pb-3">
            <currentSection.icon className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">{currentSection.label}</h3>
            {hasChanges && (
              <span className="ml-auto rounded-full border border-warning/35 bg-warning/18 px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
                Unsaved changes
              </span>
            )}
          </div>

          {loading ? (
            <div className="max-w-xl space-y-3 py-2">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={`sk-${i}`} className="space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          ) : sectionSettings.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No configuration keys are registered for {currentSection.label} on the backend.
            </p>
          ) : (
            <>
              <div className="flex max-w-xl flex-col gap-3">
                {sectionSettings.map((setting) => {
                  const val = drafts[setting.key];
                  const fieldId = `setting-${setting.key}`;
                  if (typeof setting.value_json === "boolean") {
                    return (
                      <div
                        key={setting.key}
                        className="flex items-center justify-between gap-4 rounded-lg border border-border px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <Label htmlFor={fieldId} className="text-sm font-medium">
                            {formatKeyLabel(setting.key)}
                          </Label>
                          {setting.description && (
                            <p className="text-xs text-muted-foreground">{setting.description}</p>
                          )}
                        </div>
                        <Switch
                          id={fieldId}
                          checked={Boolean(val)}
                          onCheckedChange={(checked) =>
                            setDrafts((prev) => ({ ...prev, [setting.key]: checked }))
                          }
                        />
                      </div>
                    );
                  }

                  const isObject =
                    typeof setting.value_json === "object" && setting.value_json !== null;
                  const strVal = String(val ?? "");
                  const isLong = isObject || strVal.length > 80;
                  const jsonErr = jsonErrors[setting.key];

                  return (
                    <div key={setting.key} className="grid gap-1.5">
                      <Label htmlFor={fieldId}>{formatKeyLabel(setting.key)}</Label>
                      {setting.description && (
                        <p className="text-xs text-muted-foreground">{setting.description}</p>
                      )}
                      {isLong ? (
                        <Textarea
                          id={fieldId}
                          rows={isObject ? 4 : 3}
                          value={strVal}
                          aria-invalid={Boolean(jsonErr)}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [setting.key]: e.target.value }))
                          }
                          className={isObject ? "font-mono text-xs" : undefined}
                        />
                      ) : (
                        <Input
                          id={fieldId}
                          type={typeof setting.value_json === "number" ? "number" : "text"}
                          value={strVal}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [setting.key]: e.target.value }))
                          }
                        />
                      )}
                      {jsonErr && (
                        <p className="text-xs text-destructive" role="alert">
                          {jsonErr}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex gap-2 border-t border-border pt-4">
                <Button
                  size="sm"
                  disabled={saving || !hasChanges || hasJsonErrors}
                  onClick={() => void handleSave()}
                >
                  {saving ? "Saving…" : "Save changes"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || !hasChanges}
                  onClick={handleDiscard}
                >
                  Cancel
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
