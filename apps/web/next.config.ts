import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    // Workspace packages ship TypeScript source.
    transpilePackages: ['@portal/engine', '@portal/ui', '@portal/config-fs'],
    // forbidden() for screens a role may not open.
    experimental: { authInterrupts: true },
    // Config JSON is read at request time; keep it in the server output.
    outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
    outputFileTracingIncludes: { '/**': ['../../config/**/*'] },
    poweredByHeader: false,
};

export default nextConfig;
