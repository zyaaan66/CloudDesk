"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FieldError, FormBanner } from "@/components/ui/form";
import { ApiError } from "@/lib/api-client";
import { safeNextPath } from "@/features/shell/auth-gate";
import { useAuth } from "./auth-context";

const schema = z.object({
  email: z.string().min(1, "Enter your e-mail address").email("Enter a valid e-mail address"),
  password: z.string().min(1, "Enter your password"),
});
type LoginValues = z.infer<typeof schema>;

function messageFor(error: ApiError): string {
  if (error.status === 0) return "Can’t reach the server. Check that the API is running and try again.";
  if (error.status === 429) return "Too many attempts. Wait a minute before trying again.";
  if (error.status === 401 || error.status === 423) return error.message;
  return error.message;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { state, login } = useAuth();
  const [banner, setBanner] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const destination = safeNextPath(params.get("next")) ?? "/dashboard";

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  // Someone who already has a session has no reason to see this page.
  useEffect(() => {
    if (state.status === "authenticated") router.replace(destination);
  }, [state.status, destination, router]);

  const onSubmit = async (values: LoginValues) => {
    setBanner(null);
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.name.split(" ")[0]}`);
      router.replace(destination);
    } catch (caught) {
      const error = caught instanceof ApiError ? caught : new ApiError({ status: 0, message: "Unexpected error." });
      if (error.status === 422 && error.errors) {
        for (const [field, messages] of Object.entries(error.errors)) {
          if (field === "email" || field === "password") setError(field, { type: "server", message: messages[0] });
        }
        return;
      }
      setBanner(messageFor(error));
    }
  };

  if (state.status === "loading") {
    return <p className="text-muted" style={{ fontSize: 11 }} aria-live="polite">Checking your session…</p>;
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBanner message={banner} />
      <label className="form-field">
        <span>Email</span>
        <div className="auth-input-wrap">
          <Mail size={15} className="auth-input-icon" aria-hidden="true" />
          <input
            type="email"
            autoComplete="username"
            autoFocus
            placeholder="you@company.com"
            {...register("email")}
            aria-invalid={!!errors.email}
          />
        </div>
        <FieldError message={errors.email?.message} />
      </label>
      <label className="form-field">
        <span>Password</span>
        <div className="auth-input-wrap auth-password-wrap">
          <Lock size={15} className="auth-input-icon" aria-hidden="true" />
          <input
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            {...register("password")}
            aria-invalid={!!errors.password}
          />
          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        <FieldError message={errors.password?.message} />
      </label>
      <Button type="submit" className="auth-submit" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <RefreshCw size={15} className="spin" />
            <span>Logging in...</span>
          </>
        ) : (
          <>
            <span>Login</span>
            <ArrowRight size={15} />
          </>
        )}
      </Button>
      <div className="auth-form-meta">
        <span className="auth-secure-note">
          <ShieldCheck size={13} aria-hidden="true" />
          Secure authentication · Protected session
        </span>
        <span className="auth-support-note">Need help? Contact IT Support.</span>
      </div>
    </form>
  );
}
