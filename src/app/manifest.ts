import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Xperts CRM",
    short_name: "Xperts",
    description: "Marketing performance, finances and AI agents in one place.",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f7fd",
    theme_color: "#f4f7fd",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
