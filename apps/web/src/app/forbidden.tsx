import Link from 'next/link';

export default function Forbidden() {
    return (
        <main style={{ fontFamily: 'system-ui', padding: 32 }}>
            <h1>Not allowed</h1>
            <p>Your role cannot open this screen.</p>
            <Link href="/">Back to start</Link>
        </main>
    );
}
