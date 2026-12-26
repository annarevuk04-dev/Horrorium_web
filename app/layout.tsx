import type { Metadata } from "next";
import { Caveat, Dela_Gothic_One, Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Nav } from "@/components/Nav";
import "./globals.css";

const text = Sofia_Sans({ variable: "--font-text", subsets: ["latin", "cyrillic"] });
const display = Sofia_Sans_Extra_Condensed({ variable: "--font-display", subsets: ["latin", "cyrillic"], weight: "800" });
const heading = Dela_Gothic_One({ variable: "--font-heading", subsets: ["latin", "cyrillic"], weight: "400" });
// Рукописний шрифт для нотаток у щоденнику. Потрібен не на кожній сторінці, тож наперед не вантажимо.
const hand = Caveat({ variable: "--font-hand", subsets: ["latin", "cyrillic"], weight: "600", preload: false });

export const metadata: Metadata = {
  title: { default: "Horrorium: архів фільмів жахів", template: "%s · Horrorium" },
  description: "Архів фільмів жахів із рейтингами IMDb, фактами, власними списками та персональними порадами.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" className={`${text.variable} ${display.variable} ${heading.variable} ${hand.variable}`}>
      <body>
        <header className="site-header">
          <Link href="/" className="wordmark">Horrorium</Link>
          <Suspense><Nav /></Suspense>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <p>
            Рейтинги: Information courtesy of <a href="https://www.imdb.com">IMDb</a>. Used with permission.
            Факти: <a href="https://uk.wikipedia.org">Вікіпедія</a>, ліцензія{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.uk">CC BY-SA 4.0</a>.
            Піджанри: <a href="https://www.wikidata.org">Вікідані</a>.
          </p>
          {process.env.NEXT_PUBLIC_POSTERS && <p>
            Постери, описи й трейлери: <a href="https://www.themoviedb.org">TMDB</a>.
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>}
        </footer>
      </body>
    </html>
  );
}
