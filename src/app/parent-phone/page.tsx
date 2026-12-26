import type { Metadata, Viewport } from "next";
import { ParentPhone } from "@/components/parent-phone/parent-phone";

export const metadata: Metadata = { title: "Parent Phone", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0f1a2b" };

export default function ParentPhonePage() {
  return <ParentPhone />;
}
