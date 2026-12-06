import type { Metadata, Viewport } from "next";
import { Geist_Mono, Raleway } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import { cn } from "@/lib/utils";
import { auth } from "@/lib/auth";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const raleway = Raleway({
  variable: "--font-raleway",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Swat Clubs",
  description:
    "Discover student organizations at Swarthmore College: browse, search, and bookmark clubs.",
  applicationName: "Swat Clubs",
  appleWebApp: {
    capable: true,
    title: "Swat Clubs",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbfcfe",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Display only; every mutation and protected page re-checks the session
  // itself.
  const session = await auth();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      className={cn(
        "h-full",
        "antialiased",
        raleway.variable,
        geistMono.variable,
        "font-sans",
      )}
    >
      <head>
        {/* Privacy-friendly analytics by Plausible */}
        <script
          async
          nonce={nonce}
          src="https://plausible.sccs.swarthmore.edu/js/pa-j74xOoT2bxp0YTUZwe_wQ.js"
        />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init()",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-100 focus:rounded-xl focus:bg-sccs-ink focus:px-4 focus:py-2 focus:font-semibold focus:text-white focus:outline-2 focus:outline-offset-2 focus:outline-sccs-orange"
        >
          Skip to content
        </a>
        <Header
          userName={session?.user?.name ?? session?.user?.email ?? null}
          isAdmin={session?.user?.isAdmin ?? false}
          isOseAdmin={session?.user?.isOseAdmin ?? false}
        />
        <div id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
        <Footer />
      </body>
    </html>
  );
}
