/** @type {import('next').NextConfig} */
const assetPrefix = (process.env.NEXT_PUBLIC_ASSET_PREFIX || '').replace(/\/$/, '');
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');

const nextConfig = {
  ...(assetPrefix ? { assetPrefix } : {}),
  ...(basePath ? { basePath } : {}),
  // Profile/avatar uploads are sent through a Server Action. Keep this above
  // the client-side 2 MB image validation so production requests are not
  // rejected by Next before the action can process them.
  experimental: {
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.(mp3|wav|ogg)$/,
      use: {
        loader: 'file-loader',
        options: {
          publicPath: '/_next/static/sounds/',
          outputPath: 'static/sounds/',
          name: '[name].[hash].[ext]',
          esModule: false,
        },
      },
    });
    return config;
  },
  images: {
    contentDispositionType: 'inline',
    formats: ['image/avif', 'image/webp'],
    qualities: [75, 80, 85],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'dotnet.quizard.live',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
        pathname: '/wikipedia/**',
      },
      {
        protocol: 'https',
        hostname: 's3.quizard.live',
        pathname: '/quizard-images/**',
      },
      // Local Node API image URLs returned during development.
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '5001',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '5001',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '5000',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '5000',
        pathname: '/**',
      },
    ],
  },
  // Turbopack configuration (empty for now, as defaults handle standard assets)
  turbopack: {},

  // Discovery: advertise the API catalog (RFC 9727) and OpenAPI description via a
  // Link response header (RFC 8288) on every response, so agents can find the
  // machine-readable descriptions without guessing well-known paths.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Link',
            value:
              '</.well-known/api-catalog>; rel="api-catalog", ' +
              '</openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json;version=3.1", ' +
              '</openapi.json>; rel="describedby"',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'Content-Security-Policy-Report-Only', value: "default-src 'self'; img-src 'self' data: blob: http://127.0.0.1:5001 http://localhost:5001 http://127.0.0.1:5000 http://localhost:5000 https:; font-src 'self' https: data:; style-src 'self' 'unsafe-inline' https:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; connect-src 'self' https:; frame-src 'self' https:;" },
        ],
      },
    ];
  },
};

export default nextConfig;
