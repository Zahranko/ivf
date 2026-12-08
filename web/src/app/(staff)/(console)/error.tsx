"use client";

import { Icon } from "@/components/Icon";

export default function ConsoleError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="page">
      <div className="card empty">
        <Icon name="alert" size={30} />
        <h3>This page couldn&apos;t load</h3>
        <p>{error.message || "The service may be busy. Try again in a moment."}</p>
        <button className="btn btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
