"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { FiArrowDown, FiArrowRight } from "react-icons/fi";

const MATERIALS = [
  {
    index: "01",
    title: "Milled aluminum housing",
    spec: "6061-T6 · bead-blasted matte finish",
    detail:
      "Acoustic chambers are CNC-turned from solid billet blocks to suppress enclosure resonance below audible thresholds.",
  },
  {
    index: "02",
    title: "50 mm planar-hybrid driver",
    spec: "10 Hz – 42 kHz · 38 Ω impedance",
    detail:
      "A low-mass diaphragm suspended between dual neodymium arrays delivers transient precision at modest amplifier loads.",
  },
  {
    index: "03",
    title: "Full-grain memory leather",
    spec: "Replaceable magnetic ear cushions",
    detail:
      "Hand-stitched lambskin cushions seal evenly over long studio sessions and swap cleanly without tools.",
  },
];

const EDITIONS = [
  {
    sku: "AUR-ONE-OBS",
    name: "AUREN One — Obsidian",
    finish: "Anodized charcoal / dark brass",
    leadTime: "In retail distribution",
  },
  {
    sku: "AUR-ONE-SLT",
    name: "AUREN One — Raw Slate",
    finish: "Brushed silver / walnut ring",
    leadTime: "In retail distribution",
  },
  {
    sku: "AUR-DAC-02",
    name: "AUREN Reference Desk Amp",
    finish: "Balanced Class-A · 4.4 mm",
    leadTime: "Limited studio allocation",
  },
];

export function AurenBrandView() {
  const prefersReducedMotion = useReducedMotion();
  const revealSectionRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: revealSectionRef,
    offset: ["start end", "end start"],
  });

  const imageScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.08, 1.0, 0.96]);
  const imageY = useTransform(scrollYProgress, [0, 1], [36, -36]);
  const captionOpacity = useTransform(scrollYProgress, [0.15, 0.4, 0.85], [0.35, 1, 0.65]);

  return (
    <div className="auren-shell min-h-screen">
      {/* Minimal editorial header */}
      <header className="sticky top-0 z-30 border-b auren-hairline bg-[#0d0e10]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link
            href="/brand"
            className="text-sm font-medium tracking-[0.26em] uppercase text-[#f3f1ec]"
          >
            AUREN
          </Link>

          <nav aria-label="AUREN navigation" className="hidden sm:flex items-center gap-7 text-xs tracking-wide text-[#b5b0a6]">
            <a href="#architecture" className="hover:text-[#f3f1ec] transition-colors">
              Architecture
            </a>
            <a href="#materials" className="hover:text-[#f3f1ec] transition-colors">
              Materials
            </a>
            <a href="#retailers" className="hover:text-[#f3f1ec] transition-colors">
              Retailers
            </a>
          </nav>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 border border-[#f3f1ec]/25 px-3.5 py-2 text-xs tracking-wide text-[#f3f1ec] hover:bg-[#f3f1ec] hover:text-[#0d0e10] transition-colors"
          >
            Dealer portal <FiArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Dark studio hero */}
      <section className="mx-auto max-w-6xl px-6 pt-16 pb-20 md:pt-24 md:pb-28">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#a59f94]">
              Series 01 · Reference Listening
            </p>
            <h1 className="text-4xl font-light leading-[1.06] tracking-[-0.03em] text-[#f3f1ec] sm:text-5xl md:text-6xl">
              Built to disappear between you and the recording.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-[#b5b0a6]">
              AUREN One is an open-back acoustic instrument machined in small runs for
              mastering rooms and independent hi-fi retailers.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 bg-[#f3f1ec] px-5 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#0d0e10] hover:bg-white transition-colors"
              >
                Explore craft <FiArrowDown className="h-3.5 w-3.5" />
              </a>
              <a
                href="#retailers"
                className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#d5d0c7] hover:text-white underline underline-offset-4"
              >
                Wholesale inquiries
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden border auren-hairline bg-[#141518]">
              <Image
                src="/images/auren-hero.jpg"
                alt="AUREN One open-back reference headphones on a dark basalt studio plinth"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Memorable scroll-linked product reveal */}
      <section
        id="architecture"
        ref={revealSectionRef}
        className="border-y auren-hairline bg-[#111215] py-20 md:py-28"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#a59f94]">
                Acoustic architecture
              </p>
              <h2 className="mt-2 text-2xl font-light tracking-tight text-[#f3f1ec] md:text-3xl">
                Every millimeter serves airflow.
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-[#a59f94]">
              An open hexagonal grille lets back-wave pressure dissipate evenly, eliminating
              cup coloration across vocal and orchestral frequencies.
            </p>
          </div>

          <div className="relative aspect-[16/9] w-full overflow-hidden border auren-hairline bg-[#0d0e10]">
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { scale: imageScale, y: imageY }
              }
              className="relative h-full w-full will-change-transform"
            >
              <Image
                src="/images/auren-detail.jpg"
                alt="Macro detail of AUREN anodized aluminum acoustic grille and mesh"
                fill
                sizes="(max-width: 1200px) 100vw, 1152px"
                className="object-cover"
              />
            </motion.div>
          </div>

          <motion.div
            style={prefersReducedMotion ? undefined : { opacity: captionOpacity }}
            className="mt-8 grid grid-cols-2 gap-6 border-t auren-hairline pt-6 sm:grid-cols-4"
          >
            {[
              ["10 – 42 kHz", "Frequency response"],
              ["38 Ω", "Nominal impedance"],
              ["342 g", "Mass without cable"],
              ["< 0.08%", "THD at 1 kHz / 100 dB"],
            ].map(([value, label]) => (
              <div key={label}>
                <p className="text-xl font-light tracking-tight text-[#f3f1ec] tabular-nums">
                  {value}
                </p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.12em] text-[#9b958a]">
                  {label}
                </p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Material details */}
      <section id="materials" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#a59f94]">
          Materials & engineering
        </p>
        <div className="mt-8 divide-y auren-hairline border-y auren-hairline">
          {MATERIALS.map((item) => (
            <div
              key={item.index}
              className="grid grid-cols-1 gap-4 py-8 md:grid-cols-12 md:items-baseline transition-colors hover:bg-[#141518] px-2 -mx-2"
            >
              <span className="text-xs font-mono text-[#8e887e] md:col-span-1">
                {item.index}
              </span>
              <h3 className="text-lg font-light text-[#f3f1ec] md:col-span-4">
                {item.title}
              </h3>
              <p className="text-xs font-mono text-[#a59f94] md:col-span-3">
                {item.spec}
              </p>
              <p className="text-sm leading-relaxed text-[#b5b0a6] md:col-span-4">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Retailer / distribution CTA */}
      <section
        id="retailers"
        className="border-t auren-hairline bg-[#111215] py-20 md:py-24"
      >
        <div className="mx-auto max-w-6xl px-6 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#a59f94]">
              Trade & retail stockists
            </p>
            <h2 className="text-2xl font-light tracking-tight text-[#f3f1ec] md:text-3xl">
              Allocated through Stockora operations.
            </h2>
            <p className="text-sm leading-relaxed text-[#b5b0a6]">
              Authorized distributors and retail teams manage live warehouse inventory,
              order approvals, and dispatch timelines inside Stockora.
            </p>
            <div className="pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 bg-[#f3f1ec] px-5 py-3 text-xs font-medium uppercase tracking-[0.14em] text-[#0d0e10] hover:bg-white transition-colors"
              >
                Open Stockora suite <FiArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y auren-hairline border-y auren-hairline">
            {EDITIONS.map((edition) => (
              <div
                key={edition.sku}
                className="flex flex-wrap items-center justify-between gap-3 py-5"
              >
                <div>
                  <p className="text-sm font-medium text-[#f3f1ec]">{edition.name}</p>
                  <p className="mt-0.5 text-xs text-[#a59f94]">{edition.finish}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs text-[#d5d0c7]">{edition.sku}</p>
                  <p className="mt-0.5 text-[11px] text-[#9b958a]">{edition.leadTime}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t auren-hairline py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#8e887e]">
          <span>AUREN Audio · Public Showcase (no tenant data exposed)</span>
          <Link href="/login" className="text-[#c8c2b7] hover:text-white">
            Sign in to Stockora →
          </Link>
        </div>
      </footer>
    </div>
  );
}
