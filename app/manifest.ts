import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AI ROOM — Multi-Agent Workspace",
    short_name: "AI ROOM",
    description: "Farklı yapay zekâ modellerini tek bir çalışma alanında buluştur.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#080b12",
    theme_color: "#080b12",
    categories: ["productivity", "developer", "utilities"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any"
      }
    ]
  };
}
