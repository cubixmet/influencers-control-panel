import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SelectOption = string | { value: string; label: string };

export type FieldDef =
  | {
      name: string;
      label: string;
      type?: "text" | "email" | "tel" | "number";
      placeholder?: string;
      required?: boolean;
    }
  | { name: string; label: string; type: "textarea"; placeholder?: string; required?: boolean }
  | {
      name: string;
      label: string;
      type: "select";
      options: readonly SelectOption[];
      required?: boolean;
    }
  | { name: string; label: string; type: "switch" };

export type FormValues = Record<string, string | boolean>;

function validateFields(fields: FieldDef[], values: FormValues): Record<string, string> {
  const errs: Record<string, string> = {};
  for (const f of fields) {
    if (f.type === "switch") continue;
    const raw = String(values[f.name] ?? "").trim();
    if ("required" in f && f.required && !raw) {
      errs[f.name] = `${f.label} is required`;
      continue;
    }
    if (!raw) continue;
    if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      errs[f.name] = "Enter a valid email address";
    } else if (f.type === "number" && Number.isNaN(Number(raw))) {
      errs[f.name] = "Enter a valid number";
    }
  }
  return errs;
}

function Fields({
  fields,
  values,
  set,
  errors,
  touched,
  onBlur,
}: {
  fields: FieldDef[];
  values: FormValues;
  set: (k: string, v: string | boolean) => void;
  errors: Record<string, string>;
  touched: Record<string, boolean>;
  onBlur: (k: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((f) => {
        const id = `f-${f.name}`;
        const wide = f.type === "textarea";
        const err = touched[f.name] ? errors[f.name] : undefined;
        if (f.type === "switch") {
          return (
            <div
              key={f.name}
              className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 sm:col-span-2"
            >
              <Label htmlFor={id}>{f.label}</Label>
              <Switch
                id={id}
                checked={Boolean(values[f.name])}
                onCheckedChange={(v) => set(f.name, v)}
              />
            </div>
          );
        }
        return (
          <div key={f.name} className={wide ? "grid gap-1.5 sm:col-span-2" : "grid gap-1.5"}>
            <Label htmlFor={id}>
              {f.label}
              {"required" in f && f.required && (
                <span className="ml-0.5 text-destructive" aria-hidden="true">
                  *
                </span>
              )}
            </Label>
            {f.type === "select" ? (
              <Select
                value={String(values[f.name] ?? "")}
                onValueChange={(v) => {
                  set(f.name, v);
                  onBlur(f.name);
                }}
              >
                <SelectTrigger id={id} className="h-10" aria-invalid={Boolean(err)}>
                  <SelectValue placeholder={`Select ${f.label.toLowerCase()}`} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {f.options.map((o) => {
                    const val = typeof o === "string" ? o : o.value;
                    const lbl = typeof o === "string" ? o : o.label;
                    return (
                      <SelectItem key={val} value={val}>
                        {lbl}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            ) : f.type === "textarea" ? (
              <Textarea
                id={id}
                rows={3}
                placeholder={f.placeholder}
                value={String(values[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
                onBlur={() => onBlur(f.name)}
                aria-invalid={Boolean(err)}
              />
            ) : (
              <Input
                id={id}
                className="h-10"
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                value={String(values[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
                onBlur={() => onBlur(f.name)}
                aria-invalid={Boolean(err)}
              />
            )}
            {err && (
              <p className="text-xs text-destructive" role="alert">
                {err}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function useForm(open: boolean, initial: FormValues) {
  const [values, setValues] = useState<FormValues>(initial);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  // reset whenever opened with new initial values
  const key = JSON.stringify(initial);
  useEffect(() => {
    if (open) {
      setValues(JSON.parse(key) as FormValues);
      setTouched({});
      setSubmitting(false);
    }
  }, [open, key]);
  return {
    values,
    set: (k: string, v: string | boolean) => setValues((s) => ({ ...s, [k]: v })),
    touched,
    touch: (k: string) => setTouched((s) => ({ ...s, [k]: true })),
    touchAll: (fields: FieldDef[]) =>
      setTouched(Object.fromEntries(fields.map((f) => [f.name, true]))),
    submitting,
    setSubmitting,
  };
}

interface FormProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  fields: FieldDef[];
  initial?: FormValues;
  submitLabel?: string;
  onSubmit: (values: FormValues) => Promise<void> | void;
  children?: ReactNode;
}

/** Centered modal form (bottom-friendly on mobile via 95vw + scrollable body). */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  initial = {},
  submitLabel = "Save",
  onSubmit,
  children,
}: FormProps) {
  const { values, set, touched, touch, touchAll, submitting, setSubmitting } = useForm(
    open,
    initial,
  );
  const errors = validateFields(fields, values);
  const invalid = Object.keys(errors).length > 0;

  const handleSubmit = async () => {
    touchAll(fields);
    if (invalid || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch {
      // Keep dialog open so user can retry or inspect error toast
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <Fields
          fields={fields}
          values={values}
          set={set}
          errors={errors}
          touched={touched}
          onBlur={touch}
        />
        {children}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-10"
            disabled={submitting || invalid}
            onClick={() => void handleSubmit()}
          >
            {submitting ? "Saving…" : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Side drawer form used for edits. */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  fields,
  initial = {},
  submitLabel = "Save changes",
  onSubmit,
}: FormProps) {
  const { values, set, touched, touch, touchAll, submitting, setSubmitting } = useForm(
    open,
    initial,
  );
  const errors = validateFields(fields, values);
  const invalid = Object.keys(errors).length > 0;

  const handleSubmit = async () => {
    touchAll(fields);
    if (invalid || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch {
      // Keep drawer open on error
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 px-4">
          <Fields
            fields={fields}
            values={values}
            set={set}
            errors={errors}
            touched={touched}
            onBlur={touch}
          />
        </div>
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-background p-4">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-10"
            disabled={submitting || invalid}
            onClick={() => void handleSubmit()}
          >
            {submitting ? "Saving…" : submitLabel}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Confirmation dialog that requires a reason note. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (open) {
      setReason("");
      setTouched(false);
      setSubmitting(false);
    }
  }, [open]);

  const reasonMissing = !reason.trim();

  const handleConfirm = async () => {
    setTouched(true);
    if (reasonMissing || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(reason.trim());
      onOpenChange(false);
    } catch {
      // Keep dialog open on error
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="reason">
            Reason (saved to audit log)
            <span className="ml-0.5 text-destructive" aria-hidden="true">
              *
            </span>
          </Label>
          <Textarea
            id="reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && reasonMissing}
            placeholder="Explain why…"
          />
          {touched && reasonMissing && (
            <p className="text-xs text-destructive" role="alert">
              Please provide a reason
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-10"
            variant={destructive ? "destructive" : "default"}
            disabled={submitting || reasonMissing}
            onClick={() => void handleConfirm()}
          >
            {submitting ? "Saving…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Simple yes/no confirm. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = true,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    if (open) setSubmitting(false);
  }, [open]);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // Keep dialog open on error
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            className="h-10"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? "Saving…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const saved = (title: string, description?: string) =>
  toast.success(title, description ? { description } : undefined);
