import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Lock, Paperclip, Send, X } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Ticket, TicketMessage } from "@/data/types";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/admin-api";
import { getSession } from "@/lib/auth";

const STATUSES: Ticket["status"][] = ["open", "in progress", "waiting", "resolved", "closed"];
const PRIORITIES: Ticket["priority"][] = ["low", "medium", "high", "urgent"];
const UNASSIGNED_VALUE = "__unassigned__";

interface StaffOption {
  userId: string;
  name: string;
  email: string;
}

export const Route = createFileRoute("/support/$id")({
  loader: async ({ params }) => {
    try {
      const data = await adminApi.getSupportTicketDetail(params.id);
      if (data && data.id) {
        let rawMsgs: any[] = [];
        try {
          rawMsgs = await adminApi.getSupportTicketMessages(params.id);
        } catch {
          rawMsgs = [];
        }
        const ticket: Ticket & { assigneeEmail?: string } = {
          id: String(data.id),
          user: data.user || data.user_name || data.user_email || "Platform User",
          subject: data.subject || "Support Inquiry",
          category: data.category || "General",
          priority: (data.priority ? data.priority.toLowerCase() : "medium") as Ticket["priority"],
          status: (data.status
            ? data.status.toLowerCase().replace(/_/g, " ")
            : "open") as Ticket["status"],
          created:
            data.created ||
            (data.created_at ? new Date(data.created_at).toLocaleDateString() : "—"),
          assignee: data.assignee || data.assignee_name || "Unassigned",
          assigneeEmail: data.assignee_email || "",
        };
        const list = Array.isArray(rawMsgs) ? rawMsgs : [];
        const messages: TicketMessage[] = list
          .filter((m: any) => !m.is_internal_note)
          .map((m: any) => ({
            id: String(m.id),
            from: m.is_staff ? "staff" : "user",
            author: m.author_name || m.author_email || (m.is_staff ? "Support Staff" : ticket.user),
            body: m.body,
            attachmentUrl: m.attachment_url || undefined,
            time: m.created_at
              ? new Date(m.created_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—",
          }));
        const notes = list
          .filter((m: any) => m.is_internal_note)
          .map((m: any) => ({
            author: m.author_name || m.author_email || "Staff",
            body: m.body,
            time: m.created_at
              ? new Date(m.created_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—",
          }));
        return { ticket, initialMessages: messages, initialNotes: notes };
      }
      throw notFound();
    } catch (err: any) {
      console.error("Failed to load live support ticket:", err);
      if (err?.response?.status === 404 || err?.isNotFound) {
        throw notFound();
      }
      throw err;
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData)
      return {
        meta: [
          { title: "Ticket unavailable — SaaS Manager" },
          { name: "robots", content: "noindex" },
        ],
      };
    const title = `${loaderData.ticket.id} · ${loaderData.ticket.subject}`;
    const description = `Support conversation with ${loaderData.ticket.user}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="panel flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-sm font-semibold">Ticket not found</p>
      <Button asChild variant="outline" size="sm">
        <Link to="/support">Back to support tickets</Link>
      </Button>
    </div>
  ),
  component: TicketConsole,
});

function TicketConsole() {
  const { ticket, initialMessages, initialNotes } = Route.useLoaderData();
  const session = getSession();
  const currentAdminName = session?.name || session?.email || "Staff";

  const [status, setStatus] = useState<Ticket["status"]>(ticket.status);
  const [priority, setPriority] = useState<Ticket["priority"]>(ticket.priority);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [assigneeId, setAssigneeId] = useState<string>(UNASSIGNED_VALUE);
  const [messages, setMessages] = useState<TicketMessage[]>(initialMessages);
  const [notes, setNotes] = useState(initialNotes);
  const [reply, setReply] = useState("");
  const [showAttach, setShowAttach] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [addingNote, setAddingNote] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef(initialMessages.length);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const attachmentUrlError = (() => {
    const raw = attachmentUrl.trim();
    if (!showAttach || !raw) return null;
    try {
      const u = new URL(raw);
      return u.protocol === "http:" || u.protocol === "https:"
        ? null
        : "Attachment URL must start with http:// or https://";
    } catch {
      return "Enter a valid URL (e.g. https://...)";
    }
  })();

  useEffect(() => {
    let active = true;
    adminApi
      .getStaff()
      .then((res: any) => {
        if (!active) return;
        const list = res?.results || (Array.isArray(res) ? res : []);
        const opts: StaffOption[] = list
          .filter((s: any) => s.user?.id && s.is_active !== false)
          .map((s: any) => {
            const u = s.user;
            const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ");
            return {
              userId: String(u.id),
              name: fullName || u.email,
              email: u.email,
            };
          });
        setStaffOptions(opts);
        const matched = opts.find(
          (o) =>
            (ticket.assigneeEmail && o.email === ticket.assigneeEmail) ||
            o.name === ticket.assignee,
        );
        if (matched) {
          setAssigneeId(matched.userId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ticket.assignee, ticket.assigneeEmail]);

  const send = async () => {
    if (!reply.trim() || sending || attachmentUrlError) return;
    setSending(true);
    try {
      const created = await adminApi.sendSupportTicketMessage(ticket.id, {
        body: reply.trim(),
        is_internal_note: false,
        ...(attachmentUrl.trim() ? { attachment_url: attachmentUrl.trim() } : {}),
      });
      setMessages((m) => [
        ...m,
        {
          id: String(created?.id || `m-${Date.now()}`),
          from: "staff",
          author: created?.author_name || currentAdminName,
          body: created?.body || reply.trim(),
          attachmentUrl: created?.attachment_url || attachmentUrl.trim() || undefined,
          time: "Just now",
        },
      ]);
      setReply("");
      setAttachmentUrl("");
      setShowAttach(false);
      saved("Reply sent", ticket.user);
    } catch (err: any) {
      toast.error("Failed to send reply", {
        description: err?.response?.data?.detail || err?.message,
      });
    } finally {
      setSending(false);
    }
  };

  const applyStatusChange = async (newStatus: Ticket["status"]) => {
    const prevStatus = status;
    setStatus(newStatus);
    try {
      await adminApi.updateSupportTicket(ticket.id, {
        status: newStatus.toUpperCase().replace(" ", "_"),
      });
      saved("Status updated", newStatus);
    } catch (err: any) {
      setStatus(prevStatus);
      toast.error("Failed to update ticket status", {
        description: err?.response?.data?.detail || err?.message,
      });
      throw err;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/support"
        className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> All tickets
      </Link>

      <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-xs text-muted-foreground">{ticket.id}</span>
            <StatusBadge value={priority} />
            <span className="text-xs text-muted-foreground">{ticket.category}</span>
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight">{ticket.subject}</h1>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
          <UserAvatar name={ticket.user} size={34} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{ticket.user}</p>
            <p className="text-xs text-muted-foreground">Account</p>
          </div>
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            const newStatus = v as Ticket["status"];
            if (newStatus === "closed" && status !== "closed") {
              setConfirmClose(true);
              return;
            }
            void applyStatusChange(newStatus);
          }}
        >
          <SelectTrigger aria-label="Ticket status" className="h-10 w-full capitalize lg:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        <section className="panel flex min-w-0 flex-1 flex-col">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">Conversation</h2>
          </div>
          <div className="flex flex-col gap-3 p-4">
            {messages.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No messages on this ticket yet.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={cn("flex gap-2.5", m.from === "staff" && "flex-row-reverse")}
                >
                  <UserAvatar name={m.author} size={30} />
                  <div
                    className={cn(
                      "max-w-[85%] rounded-lg border px-3 py-2",
                      m.from === "staff"
                        ? "border-primary/20 bg-accent"
                        : "border-border bg-muted/50",
                    )}
                  >
                    <p className="text-xs font-semibold">
                      {m.author}{" "}
                      <span className="num font-normal text-muted-foreground">· {m.time}</span>
                    </p>
                    <p className="mt-1 break-words text-sm">{m.body}</p>
                    {m.attachmentUrl && (
                      <a
                        href={m.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs text-primary hover:underline"
                      >
                        <Paperclip className="size-3.5" /> Attachment{" "}
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
          <div className="mt-auto border-t border-border p-3">
            <Textarea
              rows={3}
              aria-label="Reply message"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={`Reply to ${ticket.user}… (Ctrl/Cmd + Enter to send)`}
            />
            {showAttach && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center gap-2">
                  <Input
                    type="url"
                    aria-label="Attachment URL"
                    aria-invalid={Boolean(attachmentUrlError)}
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="https://... (attachment link)"
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0"
                    onClick={() => {
                      setShowAttach(false);
                      setAttachmentUrl("");
                    }}
                    aria-label="Remove attachment"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
                {attachmentUrlError && (
                  <p className="text-xs text-destructive" role="alert">
                    {attachmentUrlError}
                  </p>
                )}
              </div>
            )}
            <div className="mt-2 flex flex-wrap justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                className="h-10"
                onClick={() => setShowAttach((s) => !s)}
              >
                <Paperclip className="size-4" /> {showAttach ? "Hide link" : "Attach URL"}
              </Button>
              <Button
                className="h-10"
                disabled={sending || !reply.trim() || Boolean(attachmentUrlError)}
                onClick={() => void send()}
              >
                <Send className="size-4" /> {sending ? "Sending…" : "Send reply"}
              </Button>
            </div>
          </div>
        </section>

        <aside className="panel lg:w-80 lg:shrink-0">
          <Tabs defaultValue="details" className="p-3">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="notes">Internal notes</TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="mt-3 flex flex-col gap-3 text-sm">
              {[
                ["Ticket ID", ticket.id],
                ["Created", ticket.created],
                ["Category", ticket.category],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-border/70 pb-2">
                  <span className="text-xs text-muted-foreground">{k}</span>
                  <span className="num font-medium capitalize">{v}</span>
                </div>
              ))}
              <div className="grid gap-1.5">
                <Label htmlFor="ticket-priority" className="text-xs text-muted-foreground">
                  Priority
                </Label>
                <Select
                  value={priority}
                  onValueChange={async (v) => {
                    const nextPriority = v as Ticket["priority"];
                    const prevPriority = priority;
                    setPriority(nextPriority);
                    try {
                      await adminApi.updateSupportTicket(ticket.id, {
                        priority: nextPriority.toUpperCase(),
                      });
                      saved("Priority updated", nextPriority);
                    } catch (err: any) {
                      setPriority(prevPriority);
                      toast.error("Failed to update priority", {
                        description: err?.response?.data?.detail || err?.message,
                      });
                    }
                  }}
                >
                  <SelectTrigger id="ticket-priority" className="h-10 capitalize">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p} className="capitalize">
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ticket-assignee" className="text-xs text-muted-foreground">
                  Assigned staff
                </Label>
                <Select
                  value={assigneeId}
                  onValueChange={async (v) => {
                    const prevId = assigneeId;
                    setAssigneeId(v);
                    try {
                      await adminApi.updateSupportTicket(ticket.id, {
                        assignee_id: v === UNASSIGNED_VALUE ? null : v,
                      });
                      const matched = staffOptions.find((o) => o.userId === v);
                      saved("Ticket reassigned", matched ? matched.name : "Unassigned");
                    } catch (err: any) {
                      setAssigneeId(prevId);
                      toast.error("Failed to reassign ticket", {
                        description: err?.response?.data?.detail || err?.message,
                      });
                    }
                  }}
                >
                  <SelectTrigger id="ticket-assignee" className="h-10">
                    <SelectValue placeholder={ticket.assignee || "Unassigned"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED_VALUE}>Unassigned</SelectItem>
                    {staffOptions.map((s) => (
                      <SelectItem key={s.userId} value={s.userId}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>
            <TabsContent value="notes" className="mt-3 flex flex-col gap-2">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3" /> Only staff can see these notes.
              </p>
              {notes.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                  No internal notes yet.
                </p>
              ) : (
                notes.map((n, i) => (
                  <div
                    key={i}
                    className="rounded-md border border-warning/35 bg-warning/10 p-2.5 text-sm"
                  >
                    <p className="text-xs font-semibold">
                      {n.author}{" "}
                      <span className="num font-normal text-muted-foreground">· {n.time}</span>
                    </p>
                    <p className="mt-0.5 break-words">{n.body}</p>
                  </div>
                ))
              )}
              <Textarea
                rows={2}
                aria-label="Internal note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a private note…"
              />
              <Button
                variant="outline"
                className="h-10"
                disabled={addingNote || !note.trim()}
                onClick={async () => {
                  if (!note.trim()) return;
                  setAddingNote(true);
                  try {
                    const created = await adminApi.sendSupportTicketMessage(ticket.id, {
                      body: note.trim(),
                      is_internal_note: true,
                    });
                    setNotes((ns) => [
                      ...ns,
                      {
                        author: created?.author_name || currentAdminName,
                        body: created?.body || note.trim(),
                        time: "Just now",
                      },
                    ]);
                    setNote("");
                    saved("Internal note added");
                  } catch (err: any) {
                    toast.error("Failed to save internal note", {
                      description: err?.response?.data?.detail || err?.message,
                    });
                  } finally {
                    setAddingNote(false);
                  }
                }}
              >
                {addingNote ? "Adding…" : "Add note"}
              </Button>
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title={`Close ticket ${ticket.id}?`}
        description="Closing archives this support thread and marks it complete."
        confirmLabel="Close ticket"
        destructive
        onConfirm={() => applyStatusChange("closed")}
      />
    </div>
  );
}
