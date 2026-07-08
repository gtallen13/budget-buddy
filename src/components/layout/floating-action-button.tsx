"use client";

export default function FloatingActionButton() {
  return (
    <button
      className="
        fixed
        bottom-20
        right-5
        h-14
        w-14
        rounded-full
        bg-purple-600
        text-2xl
        text-white
        shadow-lg
      "
    >
      +
    </button>
  );
}