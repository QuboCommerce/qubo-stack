import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// Hosts allowed to load dev assets/HMR (set by scripts/dev/qd, e.g. dev.by-ali.dev).
const devOrigins = (process.env.QUBO_DEV_ORIGINS ?? "").split(",").map((h) => h.trim()).filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["postgres"],
  output: "standalone",
  experimental: {
    // proxy.ts sees every /api request; its 10 MB default would cut media and attachment uploads short.
    proxyClientMaxBodySize: "210mb",
    // Dev only. With the separate debug channel on, React on Next 16.3 can copy the same debug
    // entries millions of times in one render and fill the heap. Fixed in Next 16.4; drop this then.
    reactDebugChannel: false,
  },
  // The panel is never indexed, on any host.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default withNextIntl(nextConfig);
