export default function OrnamentalDivider({ align = 'center', className = '' }) {
  const isLeft = align === 'left';

  return (
    <div
      aria-hidden="true"
      className={`flex items-center gap-3 py-1.5 opacity-65 ${
        isLeft ? 'justify-start' : 'justify-center'
      } ${className}`}
    >
      {!isLeft && (
        <div className="flex items-center gap-2">
          <span className="h-1 w-1 rounded-full bg-copper/35" />
          <span className="h-1.5 w-1.5 rounded-full bg-copper/55" />
          <span className="h-px w-12 bg-gradient-to-r from-transparent to-copper/75 sm:w-20" />
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none" className="text-copper">
            <path d="M5.5 1L10 5.5L5.5 10L1 5.5L5.5 1Z" stroke="currentColor" strokeWidth="1.15" />
          </svg>
          <span className="h-1.5 w-1.5 rounded-full bg-copper/80" />
        </div>
      )}

      {/* Central original leaf motif */}
      <svg
        width="26"
        height="20"
        viewBox="0 0 26 20"
        fill="none"
        className="shrink-0 text-copper"
      >
        <path
          d="M13 18V4M13 14.5C9.2 14.5 6.5 11.4 6.5 7.8C10 7.8 13 10.6 13 14.5ZM13 11.5C16.8 11.5 19.5 8.4 19.5 4.8C16 4.8 13 7.6 13 11.5Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-copper/80" />
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none" className="text-copper">
          <path d="M5.5 1L10 5.5L5.5 10L1 5.5L5.5 1Z" stroke="currentColor" strokeWidth="1.15" />
        </svg>
        <span className="h-px w-16 bg-gradient-to-l from-transparent to-copper/75 sm:w-24" />
        <span className="h-1.5 w-1.5 rounded-full bg-copper/55" />
        <span className="h-1 w-1 rounded-full bg-copper/35" />
      </div>
    </div>
  );
}
