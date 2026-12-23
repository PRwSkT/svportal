import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { AppNav } from "@/components/AppNav";
import { LazyGlobalNongFahBot } from "@/components/nongfah/LazyGlobalNongFahBot";
import { PushOptInPrompt } from "@/components/PushOptInPrompt";
import { GlobalWatermark, GlobalMainContainer } from "@/components/GlobalWatermark";
import { Toaster } from "sonner";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#7B1C3E",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: "SV-Portal | โรงเรียนสมคิดวิทยา",
  description: "ระบบบริหารจัดการโรงเรียนสมคิดวิทยา",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.png", sizes: "any" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SV-Portal",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-background text-foreground relative overflow-x-hidden print:overflow-x-visible">
        {/* Global Watermark Logos (hidden on standalone public pages like /verify) */}
        <GlobalWatermark />

        <Toaster position="top-right" richColors />
        <LanguageProvider>
          <AuthProvider>
            <div className="sticky top-0 z-40">
              <AppNav />
            </div>
            <GlobalMainContainer>
              {children}
            </GlobalMainContainer>
            <LazyGlobalNongFahBot />
            <PushOptInPrompt />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
