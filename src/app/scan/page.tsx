import type { Metadata } from "next";
import { ScannerApp } from "@/components/ScannerApp";

export const metadata: Metadata = {
  title: "Scanner | VeriScan",
  description:
    "Scan barcodes, capture packaging photos, and generate verifiable authenticity reports.",
};

export default function ScanPage() {
  return <ScannerApp />;
}
