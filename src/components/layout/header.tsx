"use client";

export default function Header() {
  const month = new Date().toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
    }
  );

  return (
    <header className="sticky top-0 z-50 border-b bg-white">
      <div className="flex items-center justify-between px-4 py-4">
        <div>
          <h1 className="font-bold">
            Budget Buddy
          </h1>

          <p className="text-sm text-gray-500">
            {month}
          </p>
        </div>

        <button className="relative">
          🔔

          <span className="absolute -right-2 -top-2 rounded-full bg-red-500 px-1 text-xs text-white">
            0
          </span>
        </button>
      </div>
    </header>
  );
}