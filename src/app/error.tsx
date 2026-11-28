"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="error" role="alert">
      <h1>Evidence could not be loaded</h1>
      <p>
        Confirm PostgreSQL is running and migrations have completed. No finding
        can be confirmed from an unavailable database.
      </p>
      <button onClick={reset}>Try again</button>
    </section>
  );
}
