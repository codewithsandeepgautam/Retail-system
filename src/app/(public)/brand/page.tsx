import type { Metadata } from "next";
import { AurenBrandView } from "@/modules/brand/AurenBrandView";

export const metadata: Metadata = {
  title: "AUREN — Reference Acoustic Instruments",
  description:
    "Editorial showcase for AUREN Series 01 open-back headphones, machined aluminum housings, and authorized retail distribution.",
};

export default function BrandPage() {
  return <AurenBrandView />;
}
