import { PAGE_META } from "@/lib/i18n";
import { privateAreaMetadata } from "@/lib/site";

export const metadata = privateAreaMetadata(PAGE_META.acheteur.title);

export default function AcheteurLayout({ children }: { children: React.ReactNode }) {
  return children;
}
