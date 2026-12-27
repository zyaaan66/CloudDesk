import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { LoginBackdrop } from "@/features/auth/login-backdrop";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Sign in · CloudDesk" };

export default function LoginPage() {
  return (
    <div className="auth-scene">
      <LoginBackdrop />

      <header className="auth-topbar">
        <div className="auth-brand">
          <div className="auth-brand-mark">
            <BrandLogo size={22} />
          </div>
          <span className="auth-brand-name">
            Cloud<span>Desk</span>
          </span>
        </div>
      </header>

      <div className="auth-stage">
        <section className="auth-hero" aria-label="Platform overview">
          <div className="auth-hero-copy">
            <span className="auth-hero-eyebrow">THE</span>
            <h2 className="auth-hero-title">CloudDesk</h2>
            <p className="auth-hero-sub">IT SERVICE MANAGEMENT</p>
          </div>
        </section>

        <main className="auth-main">
          <section className="auth-glass-card" aria-label="Sign in to CloudDesk">
            <div className="auth-glass-header">
              <div className="auth-glass-logo">
                <BrandLogo size={34} />
              </div>
              <div className="auth-glass-brand">
                Cloud<span>Desk</span>
              </div>
              <h1>Selamat datang</h1>
              <p>Kelola layanan TI, pantau tiket, dan temukan solusi dalam satu ruang kerja terintegrasi.</p>
            </div>
            <Suspense fallback={<p className="text-muted" style={{ fontSize: 11, textAlign: "center" }}>Loading…</p>}>
              <LoginForm />
            </Suspense>
          </section>
        </main>
      </div>

      <footer className="auth-footer">© 2026 CloudDesk. All rights reserved.</footer>
    </div>
  );
}
