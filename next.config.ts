import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Браузеру потрібно знати лише те, чи є ключ TMDB, а не сам ключ.
  env: { NEXT_PUBLIC_POSTERS: process.env.TMDB_TOKEN ? "1" : "" },
  // Каталог читається з диска, тож його треба додати до серверної збірки.
  outputFileTracingIncludes: { "/**": ["./data/catalog.json"] },
  outputFileTracingExcludes: { "/**": ["./data/raw/**"] },
};

export default nextConfig;
