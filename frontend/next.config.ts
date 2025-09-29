import type { NextConfig } from "next";

const basePath = process.env.BASE_PATH ?? "";
const assetPrefix = process.env.ASSET_PREFIX ?? basePath;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  assetPrefix,
  images: { unoptimized: true },
  headers() {
    return Promise.resolve([
      {
        source: '/',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        ],
      },
    ]);
  }
};

export default nextConfig;


