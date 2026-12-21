import Link from 'next/link';

export default function NotFound() {
    return (
        <main style={{ fontFamily: 'system-ui', padding: 32 }}>
            <h1>Not found</h1>
            <p>This tenant, product or screen does not exist, or is not available here.</p>
            <Link href="/">Back to start</Link>
        </main>
    );
}
