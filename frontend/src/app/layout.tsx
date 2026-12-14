import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Instrument_Serif, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { MotionPreferencesProvider } from "@/lib/motion/use-motion-mode";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const DESCRIPTION =
  "Find the numbers in your data room that disagree, before an investor does. Deterministic due-diligence tie-out checks with a mandatory founder checkpoint.";

export const metadata: Metadata = {
  metadataBase: new URL("https://proofroom-delta.vercel.app"),
  title: "Proofroom — AI reads. Code checks. You decide.",
  description: DESCRIPTION,
  openGraph: {
    title: "Proofroom — AI reads. Code checks. You decide.",
    description: DESCRIPTION,
    url: "/",
    siteName: "Proofroom",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Proofroom — AI reads. Code checks. You decide.",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090B" },
    { media: "(prefers-color-scheme: light)", color: "#F6F5F1" },
  ],
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("proofroom:theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Set per request by src/proxy.ts; reading it renders every page on request, so each one gets its own nonce.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${instrumentSerif.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col bg-sheet text-ink font-sans">
        <MotionPreferencesProvider>
          <div className="flex flex-1 flex-col">{children}</div>
          <SiteFooter />
        </MotionPreferencesProvider>
      </body>
    </html>
  );
}
