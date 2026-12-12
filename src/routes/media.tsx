import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, FileVideo, HardDrive, Image as ImageIcon, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { adminApi } from "@/lib/admin-api";
import { getCdnBaseUrl } from "@/lib/api-client";
import type { MediaItem } from "@/data/types";

export const Route = createFileRoute("/media")({
  head: () => ({
    meta: [
      { title: "Media Library — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Central overview of portfolio images, videos, avatars and website media.",
      },
      { property: "og:title", content: "Media Library — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Central overview of portfolio images, videos and website media.",
      },
    ],
  }),
  component: MediaPage,
});

const mb = (kb: number) => `${(kb / 1024).toFixed(1)} MB`;

const resolveAssetUrl = (m: MediaItem) => {
  if (m.cdnUrl) return m.cdnUrl;
  const cdnBase = getCdnBaseUrl();
  return cdnBase ? `${cdnBase}/media/${m.id.toLowerCase()}/${m.name}` : "";
};

type MediaRow = MediaItem & { uploadedAt: string };

const STORAGE_QUOTA_MB = 5120; // 5 GB plan

function MediaPage() {
  const [rows, setRows] = useState<MediaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MediaRow | null>(null);
  const [deleting, setDeleting] = useState<MediaRow | null>(null);

  const loadMediaAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getMediaAssets();
      const results = Array.isArray(data) ? data : data?.results || [];
      const mapped: MediaRow[] = results.map((m: any) => ({
        id: String(m.id),
        name: m.file_name || "untitled",
        type: (m.file_type || "image").toLowerCase() as MediaItem["type"],
        creator: m.uploader_name || m.uploader_email || "Creator",
        size: m.size_kb || Math.round((m.file_size_bytes || 0) / 1024) || 0,
        uploaded: m.created_at ? new Date(m.created_at).toLocaleDateString() : "—",
        uploadedAt: m.created_at || "",
        cdnUrl: m.cdn_url || "",
      }));
      setRows(mapped);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to load media assets";
      setError(msg);
      toast.error("Failed to load media assets", { description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMediaAssets();
  }, [loadMediaAssets]);

  const copy = async (m: MediaRow) => {
    const url = resolveAssetUrl(m);
    if (!url) {
      toast.error("No CDN URL available for this asset");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("CDN URL copied", { description: url });
    } catch {
      toast.error("Couldn't access the clipboard");
    }
  };
  const totalKb = rows.reduce((a, m) => a + m.size, 0);
  const images = rows.filter((m) => m.type === "image").length;
  const videos = rows.filter((m) => m.type === "video").length;
  const quotaPct = Math.min(100, Math.round((totalKb / 1024 / STORAGE_QUOTA_MB) * 100));

  const columns: Column<MediaRow>[] = [
    {
      key: "file",
      header: "File",
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-md bg-muted text-muted-foreground">
            {r.type === "video" ? (
              <FileVideo className="size-4" />
            ) : (
              <ImageIcon className="size-4" />
            )}
          </span>
          <span className="num truncate text-xs">{r.name}</span>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span className="text-xs capitalize">{r.type}</span>,
    },
    {
      key: "creator",
      header: "Creator",
      cell: (r) => <span className="text-xs">{r.creator}</span>,
    },
    {
      key: "size",
      header: "Size",
      cell: (r) => <span className="num text-xs font-semibold">{mb(r.size)}</span>,
    },
    {
      key: "uploaded",
      header: "Uploaded",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.uploaded}</span>,
    },
  ];

  const filters: FilterDef<MediaRow>[] = [
    {
      key: "type",
      label: "File type",
      options: ["image", "video", "avatar", "website"],
      match: (r, v) => r.type === v,
    },
    {
      key: "creator",
      label: "Creator",
      options: [...new Set(rows.map((m) => m.creator))].sort(),
      match: (r, v) => r.creator === v,
    },
    {
      key: "uploaded",
      label: "Upload date",
      options: ["Last 30 days", "Last 90 days", "Older"],
      match: (r, v) => {
        const ts = new Date(r.uploadedAt || r.uploaded).getTime();
        if (Number.isNaN(ts)) return false;
        const days = (Date.now() - ts) / 86400000;
        return v === "Last 30 days" ? days <= 30 : v === "Last 90 days" ? days <= 90 : days > 90;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Media"
        description="Portfolio, profile and website media across all creator accounts."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard loading={loading} label="Files" value={String(rows.length)} icon={ImageIcon} />
        <StatCard loading={loading} label="Images" value={String(images)} icon={ImageIcon} />
        <StatCard loading={loading} label="Videos" value={String(videos)} icon={FileVideo} />
        <StatCard
          loading={loading}
          label="Storage used"
          value={`${(totalKb / 1024 / 1024).toFixed(2)} GB`}
          icon={HardDrive}
          hint="of 5 GB plan"
        />
      </div>

      <div className="panel p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs">
          <span className="font-medium">Storage usage</span>
          <span className="num text-muted-foreground">{quotaPct}% of 5 GB allocated quota</span>
        </div>
        <Progress value={quotaPct} />
      </div>

      <DataTable
        rows={rows}
        loading={loading}
        error={error}
        onRetry={() => void loadMediaAssets()}
        onRowClick={setPreview}
        columns={columns}
        filters={filters}
        getId={(r) => r.id}
        searchPlaceholder="Search file or creator…"
        search={(r, t) => r.name.toLowerCase().includes(t) || r.creator.toLowerCase().includes(t)}
        mobileCard={(r) => (
          <>
            <p className="num truncate text-sm font-semibold">{r.name}</p>
            <p className="truncate text-xs text-muted-foreground">{r.creator}</p>
            <p className="num mt-1 text-xs text-muted-foreground">
              {r.type} · {mb(r.size)} · {r.uploaded}
            </p>
          </>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              { label: "Preview", onSelect: () => setPreview(r) },
              { label: "Copy CDN URL", onSelect: () => void copy(r) },
              {
                label: "Delete",
                onSelect: () => setDeleting(r),
                destructive: true,
                separatorBefore: true,
              },
            ]}
          />
        )}
      />

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="num truncate pr-6">{preview?.name}</DialogTitle>
            <DialogDescription>Uploaded by {preview?.creator}</DialogDescription>
          </DialogHeader>
          {preview && (
            <>
              <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground">
                {resolveAssetUrl(preview) && preview.type === "video" ? (
                  <video
                    src={resolveAssetUrl(preview)}
                    controls
                    className="h-full w-full bg-black object-contain"
                  />
                ) : resolveAssetUrl(preview) ? (
                  <img
                    src={resolveAssetUrl(preview)}
                    alt={preview.name}
                    className="h-full w-full object-contain"
                  />
                ) : preview.type === "video" ? (
                  <FileVideo className="size-12" />
                ) : (
                  <ImageIcon className="size-12" />
                )}
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
                {[
                  ["Type", preview.type],
                  ["Size", mb(preview.size)],
                  ["Uploaded", preview.uploaded],
                  ["File ID", preview.id],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="num font-medium capitalize">{v}</dd>
                  </div>
                ))}
              </dl>
              {resolveAssetUrl(preview) && (
                <p className="num truncate rounded-md bg-muted px-3 py-2 text-xs">
                  {resolveAssetUrl(preview)}
                </p>
              )}
            </>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="h-10 text-destructive"
              onClick={() => preview && setDeleting(preview)}
            >
              <Trash2 className="size-4" /> Delete
            </Button>
            <Button className="h-10" onClick={() => preview && void copy(preview)}>
              <Copy className="size-4" /> Copy CDN URL
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this file?"
        description={`${deleting?.name ?? ""} will be removed from the creator's library and website. This can't be undone.`}
        confirmLabel="Delete file"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await adminApi.deleteMediaAsset(deleting.id);
            setRows((rs) => rs.filter((m) => m.id !== deleting.id));
            setPreview(null);
            saved("File deleted", deleting.name);
          } catch (err: any) {
            toast.error("Failed to delete file", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
