import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Wallet-adapter + Anchor ship some CJS; keep the default webpack handling.
  reactStrictMode: true,
  webpack: (config, { isServer }) => {
    // @anchor-lang/core's browser bundle still contains a Node-only branch
    // (require("fs") for the ANCHOR_WALLET fallback in getProvider). It is
    // never called in the browser; stub the Node builtins so the client
    // bundle builds instead of failing with "Can't resolve 'fs'".
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        os: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
};

export default nextConfig;
