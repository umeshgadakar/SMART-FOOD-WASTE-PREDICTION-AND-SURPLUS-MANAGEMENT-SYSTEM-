export default function BotanicalBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Two soft radial blush gradients */}
      <div
        className="absolute -right-32 -top-24 h-[480px] w-[480px] rounded-full opacity-55 blur-3xl dark:opacity-20"
        style={{
          background: 'radial-gradient(circle, rgba(246,213,208,0.85) 0%, rgba(253,241,234,0) 70%)',
        }}
      />
      <div
        className="absolute -bottom-32 -left-24 h-[520px] w-[520px] rounded-full opacity-50 blur-3xl dark:opacity-20"
        style={{
          background: 'radial-gradient(circle, rgba(246,213,208,0.75) 0%, rgba(253,241,234,0) 72%)',
        }}
      />

      {/* Faint botanical line art at page edges (hidden on mobile) */}
      <svg
        className="absolute right-0 top-24 hidden h-72 w-72 text-copper opacity-[0.08] dark:opacity-[0.06] lg:block"
        viewBox="0 0 220 220"
        fill="none"
      >
        <path
          d="M200 18C154 58 122 104 104 176"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M164 54C146 46 132 50 126 63C142 68 156 64 164 54Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M146 82C164 78 178 86 180 100C164 102 151 95 146 82Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M130 106C112 99 98 104 93 118C109 123 122 119 130 106Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M118 134C135 131 147 140 148 154C133 154 122 146 118 134Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      </svg>

      <svg
        className="absolute bottom-6 left-64 hidden h-64 w-64 text-maroon opacity-[0.055] dark:text-copper dark:opacity-[0.055] lg:block"
        viewBox="0 0 200 200"
        fill="none"
      >
        <path
          d="M22 178C58 138 98 102 158 72"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M58 142C50 122 56 106 71 100C76 118 71 133 58 142Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M86 118C88 98 100 86 115 84C113 102 103 114 86 118Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path
          d="M75 131C93 138 105 150 105 165C89 160 78 149 75 131Z"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      </svg>
    </div>
  );
}
