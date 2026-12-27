import type { Metadata } from "next";
import { Toaster } from "sonner";
import { AuthProvider } from "@/features/auth/auth-context";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "CloudDesk",
  description: "Enterprise IT Service Management Platform",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Inter, as in the Source A design. System fonts are the fallback. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{ style: { borderRadius: "12px", border: "1px solid #E5EDE8", color: "#12211B" } }}
        />
      </body>
    </html>
  );
}
