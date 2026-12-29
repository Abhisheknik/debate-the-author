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
  metadataBase: new URL("https://debate-the-author.vercel.app"),
  title: "Debate the Author — Active Recall Voice Debate",
  description:
    "Snap a book page and defend what you learned in a crisp 3-turn voice debate powered by Sarvam AI.",
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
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
  themeColor: "#F5F0E6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('dta_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen text-[#1C1917] antialiased">
        <div className="paper-shell mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#F5F0E6] border-x border-[#D8CFC0] md:max-w-3xl lg:my-7 lg:min-h-[calc(100vh-3.5rem)] lg:max-w-5xl lg:rounded-3xl lg:border lg:border-[#D2C8B7] lg:overflow-hidden">
          {children}
        </div>
      </body>
    </html>
  );
}
