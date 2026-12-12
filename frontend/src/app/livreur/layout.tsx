import { PAGE_META } from "@/lib/i18n";
import { privateAreaMetadata } from "@/lib/site";

export const metadata = privateAreaMetadata(PAGE_META.livreur.title);

export default function LivreurLayout({ children }: { children: React.ReactNode }) {
  return children;
}
