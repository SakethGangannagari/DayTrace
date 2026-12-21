export function HighlightText({ text = '', query = '' }) {
  const source = String(text || '');
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (!source || tokens.length === 0) return <>{source}</>;

  const regex = new RegExp(`(${tokens.join('|')})`, 'gi');
  const parts = source.split(regex);
  const matchCheck = new RegExp(`^(?:${tokens.join('|')})$`, 'i');

  return (
    <>
      {parts.map((part, idx) =>
        matchCheck.test(part) ? (
          <mark
            key={idx}
            className="rounded px-0.5 bg-[#7C3AED]/20 dark:bg-[#7C3AED]/35 text-[#5B21B6] dark:text-[#DDD6FE] font-semibold"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}
