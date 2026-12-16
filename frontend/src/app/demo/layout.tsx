import { PAGE_META } from "@/lib/i18n";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata(PAGE_META.demo, "/demo");

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return children;
}
