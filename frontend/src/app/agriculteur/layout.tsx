import { PAGE_META } from "@/lib/i18n";
import { privateAreaMetadata } from "@/lib/site";

export const metadata = privateAreaMetadata(PAGE_META.agriculteur.title);

export default function AgriculteurLayout({ children }: { children: React.ReactNode }) {
  return children;
}
