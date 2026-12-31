import type { Metadata } from "next";
import { Geist, Fraunces } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

/**
 * The display face, used only where a number or a title is meant to be looked
 * at rather than read — the age, the week count, a page's name. Everything
 * else stays in the sans, so the app keeps its quiet.
 */
const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "variable",
  axes: ["SOFT", "opsz"],
});

export const metadata: Metadata = {
  title: "Life Plan",
  description:
    "Map a whole life: decades, years and months as bubbles, a 100-year week grid, and the areas worth building around.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // `scripts/inline-theme.mjs` puts a class on this element before the first
    // paint, which the server could not have known about.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
