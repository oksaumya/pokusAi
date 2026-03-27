/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    instrumentationHook: true,
    serverComponentsExternalPackages: ["playwright", "playwright-core"],
  },
};

export default nextConfig;
