import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    // Configuration JSON is read at request time from ./config, so keep it in the server bundle trace.
    // Enables forbidden() for screens the role may not open.
    experimental: { authInterrupts: true },
    outputFileTracingIncludes: { '/**': ['./config/**/*'] },
};

export default nextConfig;
