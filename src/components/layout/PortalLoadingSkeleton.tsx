import React from "react";

export function PortalLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-surface flex">
      {/* Desktop sidebar placeholder */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-surface-container-lowest border-e border-outline-variant p-gutter-md flex-col gap-gutter-md">
        <div className="h-9 w-36 rounded bg-surface-container-low animate-pulse" />
        <div className="flex flex-col gap-gutter-xs mt-gutter-sm">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div
              key={item}
              className="h-10 w-full rounded bg-surface-container-low animate-pulse"
            />
          ))}
        </div>
      </aside>

      {/* Main area placeholder */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-surface-container-lowest border-b border-outline-variant px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="h-6 w-44 rounded bg-surface-container-low animate-pulse" />
          <div className="flex items-center gap-gutter-sm">
            <div className="h-8 w-28 rounded bg-surface-container-low animate-pulse" />
            <div className="h-8 w-24 rounded bg-surface-container-low animate-pulse" />
          </div>
        </header>

        <main className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-lg max-w-6xl w-full mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            {[1, 2, 3, 4].map((card) => (
              <div
                key={card}
                className="h-28 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md flex flex-col justify-between"
              >
                <div className="h-4 w-24 rounded bg-surface-container-low animate-pulse" />
                <div className="h-7 w-20 rounded bg-surface-container-low animate-pulse" />
              </div>
            ))}
          </div>
          <div className="h-72 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="h-5 w-48 rounded bg-surface-container-low animate-pulse" />
            <div className="h-10 w-full rounded bg-surface-container-low animate-pulse" />
            <div className="h-10 w-full rounded bg-surface-container-low animate-pulse" />
            <div className="h-10 w-3/4 rounded bg-surface-container-low animate-pulse" />
          </div>
        </main>
      </div>
    </div>
  );
}
