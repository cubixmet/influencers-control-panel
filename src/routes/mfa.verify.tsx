import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

import { AuthLayout } from "@/components/admin/AuthLayout";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { clearPendingMfa, getPendingMfa } from "@/lib/auth";
import { authService } from "@/lib/auth-service";

export const Route = createFileRoute("/mfa/verify")({
  head: () => ({
    meta: [
      { title: "Two-factor verification — SaaS Manager" },
      { name: "description", content: "Enter the 6-digit verification code sent to your email." },
      { property: "og:title", content: "Two-factor verification — SaaS Manager" },
      {
        property: "og:description",
        content: "Enter the 6-digit verification code sent to your email.",
      },
    ],
  }),
  component: MfaPage,
});

function MfaPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const pending = getPendingMfa();
    if (!pending?.mfaToken) {
      void navigate({ to: "/login", replace: true });
      return;
    }
    setMfaToken(pending.mfaToken);
    setEmail(pending.email);
  }, [navigate]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaToken || code.length < 6) return;

    setSubmitting(true);
    setErrorMessage("");

    try {
      await authService.verifyMfa(mfaToken, code);
      window.location.href = "/";
    } catch (error: any) {
      setErrorMessage(
        error?.response?.data?.detail ||
          error?.message ||
          "Invalid or expired verification code. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!mfaToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary" aria-label="Redirecting to sign in" />
      </div>
    );
  }

  return (
    <AuthLayout
      title="Two-factor verification"
      subtitle={
        email
          ? `Enter the 6-digit verification code sent to ${email}.`
          : "Enter the 6-digit verification code sent to your corporate email."
      }
    >
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive"
        >
          {errorMessage}
        </div>
      )}
      <form onSubmit={handleVerify} className="flex flex-col items-center gap-4">
        <InputOTP autoFocus maxLength={6} value={code} onChange={setCode} disabled={submitting}>
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} className="size-10 text-base sm:size-11" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <Button type="submit" className="h-10 w-full" disabled={submitting || code.length < 6}>
          {submitting ? "Verifying…" : "Verify & continue"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Didn&apos;t receive a code?{" "}
          <Link
            to="/login"
            onClick={() => clearPendingMfa()}
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>{" "}
          to request a new verification email.
        </p>
      </form>
    </AuthLayout>
  );
}
