import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [],
  },
  // Allow dev access from local network IP (e.g. 100.101.47.50)
  allowedDevOrigins: ['100.101.47.50', '192.168.0.0/16', '10.0.0.0/8'],
};

export default nextConfig;
