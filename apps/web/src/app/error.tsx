'use client';

/** Shown when a page fails, e.g. the backend is down or a config file is invalid. */
export default function ErrorPage({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <main style={{ fontFamily: 'system-ui', padding: 32 }}>
            <h1>Something went wrong</h1>
            <p>
                {process.env.NODE_ENV === 'development'
                    ? error.message
                    : `Reference: ${error.digest ?? 'n/a'}`}
            </p>
            <button onClick={reset}>Try again</button>
        </main>
    );
}
