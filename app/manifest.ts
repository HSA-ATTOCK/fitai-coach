import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FitAI Coach",
    short_name: "FitAI",
    description: "Track meals, workouts, water and weight.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#080a09",
    theme_color: "#080a09",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
