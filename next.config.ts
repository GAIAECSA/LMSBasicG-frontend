import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // Docker copia solo lo indispensable al runtime.
  reactStrictMode: true,
  poweredByHeader: false,
  // Solo verificación pública: incluye HTML/RSC, PDF y errores de esa ruta.
  async headers() {
    return [{
      source: "/certificates/verify/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store, max-age=0" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default nextConfig;
