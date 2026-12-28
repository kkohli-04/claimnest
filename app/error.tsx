'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main><h1>This page did not load</h1><p>Check your internet and try again. If it keeps happening, tell your admin.</p><p><button onClick={reset}>Try again</button></p></main>;
}
