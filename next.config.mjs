/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure we can handle larger uploads if needed
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
