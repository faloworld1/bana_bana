import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Pages publiques seulement (les espaces connectés ne sont pas indexés). */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; priority: number; changeFrequency: "daily" | "monthly" }[] = [
    { path: "/", priority: 1, changeFrequency: "daily" },
    { path: "/demo", priority: 0.6, changeFrequency: "monthly" },
    { path: "/auth/register", priority: 0.5, changeFrequency: "monthly" },
    { path: "/auth/login", priority: 0.3, changeFrequency: "monthly" },
  ];
  return pages.map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));
}
