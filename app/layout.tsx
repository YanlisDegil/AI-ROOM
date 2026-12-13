import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI ROOM — ULTRON Command System",
  description: "ULTRON tarafından yönetilen, ortak hafızalı çoklu yapay zekâ çalışma alanı.",
  applicationName: "AI ROOM",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "AI ROOM" }
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080b12"
};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>) {
  return <html lang="tr"><body>{children}</body></html>;
}
