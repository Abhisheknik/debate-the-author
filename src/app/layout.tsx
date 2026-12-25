import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Debate the Author — Active Recall Voice Debate",
  description:
    "Snap a book page and defend what you learned in a crisp 3-turn voice debate powered by Sarvam AI.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Debate the Author",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#FAF9F6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`}>
      <body className="min-h-screen bg-[#EFECE6] text-[#18181B] antialiased">
        <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#FAF9F6] shadow-sm border-x border-[#E5E7EB]/70 md:max-w-3xl lg:my-6 lg:min-h-[calc(100vh-3rem)] lg:max-w-5xl lg:rounded-2xl lg:border lg:border-[#E5E7EB] lg:overflow-hidden">
          {children}
        </div>
      </body>
    </html>
  );
}
