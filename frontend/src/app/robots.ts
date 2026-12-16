import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Pages publiques indexées ; espaces connectés et outils internes exclus. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/acheteur", "/agriculteur", "/livreur", "/equipe", "/voix-wolof", "/offline"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
