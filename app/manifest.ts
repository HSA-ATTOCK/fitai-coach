import type { MetadataRoute } from "next";

const shortcut = (name: string, url: string, icon: string) => ({
  name,
  url,
  icons: [
    { src: `/icons/shortcut-${icon}.png`, sizes: "192x192", type: "image/png" },
  ],
});

const icon = (
  name: string,
  size: number,
  purpose: "any" | "maskable" | "monochrome",
) => ({
  src: `/icons/${name}-${size}.png`,
  sizes: `${size}x${size}`,
  type: "image/png",
  // The type only knows two purposes; "monochrome" is for themed icons.
  purpose: purpose as "any",
});

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "FitAI Coach",
    short_name: "FitAI",
    description:
      "Log meals from a photo, train with guided workouts and track your progress.",
    lang: "en",
    dir: "ltr",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#080a09",
    theme_color: "#080a09",
    categories: ["fitness", "health", "lifestyle", "food"],
    launch_handler: { client_mode: "navigate-existing" },
    icons: [
      icon("icon", 192, "any"),
      icon("icon", 512, "any"),
      icon("maskable", 192, "maskable"),
      icon("maskable", 512, "maskable"),
      icon("monochrome", 512, "monochrome"),
    ],
    // The menu that opens when the app icon is pressed and held.
    shortcuts: [
      shortcut("Meal photo", "/food-history?photo=1", "camera"),
      shortcut("Start workout", "/exercise", "workout"),
      shortcut("Log water or weight", "/dashboard#quick-log", "log"),
      shortcut("Progress", "/progress", "progress"),
    ],
    screenshots: [
      ["dashboard", "Today at a glance"],
      ["exercises", "306 illustrated exercises"],
      ["workout", "Guided workouts"],
      ["meal", "Nutrition from a meal photo"],
    ].map(([name, label]) => ({
      src: `/screenshots/${name}.png`,
      sizes: "780x1688",
      type: "image/png",
      form_factor: "narrow" as const,
      label,
    })),
  };
}
