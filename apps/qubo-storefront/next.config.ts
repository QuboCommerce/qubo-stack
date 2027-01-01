import type { NextConfig } from "next";

// Hosts allowed to load dev assets/HMR (set by scripts/dev/qd, e.g. *.dev.by-ali.dev).
const devOrigins = (process.env.QUBO_DEV_ORIGINS ?? "").split(",").map((h) => h.trim()).filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  images: { unoptimized: true },
  output: "standalone",
  poweredByHeader: false,
  // Dev only. With the separate debug channel on, React on Next 16.3 can copy the same debug
  // entries millions of times in one render and fill the heap. Fixed in Next 16.4; drop this then.
  experimental: { reactDebugChannel: false },
};

export default nextConfig;
