import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI ROOM — Multi-Agent Workspace",
  description: "A collaborative workspace for multiple AI models and specialist agents."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
