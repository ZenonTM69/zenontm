/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next's built-in image resizer isn't used anywhere on this site, so it's switched off.
  images: { unoptimized: true },
};
export default nextConfig;
