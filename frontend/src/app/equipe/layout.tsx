import { privateAreaMetadata } from "@/lib/site";
import { STAFF } from "@/lib/staffMessages";

export const metadata = privateAreaMetadata(STAFF.title);

export default function EquipeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
