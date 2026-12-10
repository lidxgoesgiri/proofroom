import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Condensed } from "next/font/google";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const ibmPlexSansCondensed = IBM_Plex_Sans_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-ibm-plex-sans-condensed",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Proofroom — AI reads. Code checks. You decide.",
  description:
    "Find the numbers in your data room that disagree, before an investor does. Deterministic audit tie-out checks with a mandatory human decision checkpoint.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#111614" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${ibmPlexSans.variable} ${ibmPlexSansCondensed.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-dvh flex-col bg-sheet text-ink font-sans">
        <MotionPreferencesProvider>
          <div className="flex flex-1 flex-col">{children}</div>
          <SiteFooter />
        </MotionPreferencesProvider>
      </body>
    </html>
  );
}
