import type { Metadata } from "next";
import { Caveat, Dela_Gothic_One, Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Account } from "@/components/Account";
import { ImportOffer } from "@/components/ImportOffer";
import { Nav } from "@/components/Nav";
import "./globals.css";

const text = Sofia_Sans({ variable: "--font-text", subsets: ["latin", "cyrillic"] });
const display = Sofia_Sans_Extra_Condensed({ variable: "--font-display", subsets: ["latin", "cyrillic"], weight: "800" });
const heading = Dela_Gothic_One({ variable: "--font-heading", subsets: ["latin", "cyrillic"], weight: "400" });
// Рукописний шрифт для нотаток у щоденнику. Потрібен не на кожній сторінці, тож наперед не вантажимо.
const hand = Caveat({ variable: "--font-hand", subsets: ["latin", "cyrillic"], weight: "600", preload: false });

export const metadata: Metadata = {
  // Від цієї адреси рахується посилання на картинку opengraph-image.png, яку показують месенджери
  metadataBase: new URL("https://horrorium-web.vercel.app"),
  title: { default: "Horrorium: архів фільмів жахів", template: "%s · Horrorium" },
  description: "Знайди фільм на вечір, веди щоденник переглядів і отримуй поради за своїм смаком.",
  openGraph: { type: "website", siteName: "Horrorium", locale: "uk_UA" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" className={`${text.variable} ${display.variable} ${heading.variable} ${hand.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/" className="wordmark">Horrorium</Link>
          <Suspense><Nav /></Suspense>
          <Suspense><Account /></Suspense>
        </header>
        <ImportOffer />
        <main>{children}</main>
        {/* Джерела й застереження навмисно англійською: це юридичний текст для правовласників */}
        <footer className="site-footer" lang="en">
          <div>
            <p>
              <a href="https://www.themoviedb.org" className="tmdb-logo">
                {/* eslint-disable-next-line @next/next/no-img-element -- векторний логотип, оптимізувати нічого */}
                <img src="/tmdb.svg" alt="TMDB" height="12" />
              </a>
              Films, ratings, descriptions, images and trailers: <a href="https://www.themoviedb.org">TMDB</a>.
              This product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
            <p>
              Facts and some descriptions: <a href="https://www.wikipedia.org">Wikipedia</a>, licensed under{" "}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.en">CC BY-SA 4.0</a>.
              Subgenres: <a href="https://www.wikidata.org">Wikidata</a> and TMDB.
            </p>
          </div>
          <div>
            <p>
              Horrorium is a personal, non-commercial project. Access is free of charge: the site carries no
              advertising, sells nothing, accepts no payments or donations and generates no revenue.
            </p>
            <p>
              Horrorium does not host or stream films. Film titles, posters, stills, trailers and trademarks are the
              property of their respective owners and appear for informational purposes only; no ownership,
              affiliation or endorsement is claimed. Content is provided “as is”, without warranties of any kind.
            </p>
            <p><Link href="/privacy">Privacy policy</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
