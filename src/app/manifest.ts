import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hotel Menu", short_name: "Menu", start_url: "/", display: "standalone",
    background_color: "#faf8f4", theme_color: "#faf8f4", icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
