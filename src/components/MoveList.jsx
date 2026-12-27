import { useEffect, useRef } from 'react';

export default function MoveList({ history }) {
  const scrollRef = useRef(null);
  const lastIndex = history.length - 1;

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [history.length]);

  const rows = [];
  for (let index = 0; index < history.length; index += 2) {
    rows.push({
      number: index / 2 + 1,
      white: history[index],
      black: history[index + 1] ?? null,
      whiteIndex: index,
      blackIndex: index + 1,
    });
  }

  return (
    <div className="moves-scroll" ref={scrollRef}>
      {rows.length === 0 ? (
        <div className="moves-empty">
          <span className="moves-empty-glyph" aria-hidden="true">
            ♞
          </span>
          <p>No moves yet.</p>
          <span>Your first move opens the score sheet.</span>
        </div>
      ) : (
        <div className="moves-table">
          {rows.map((row) => (
            <div className="move-row" key={row.number}>
              <span className="move-number">{row.number}.</span>
              <span
                className={`move-san ${
                  row.whiteIndex === lastIndex ? 'is-last' : ''
                }`}
                aria-current={row.whiteIndex === lastIndex ? 'true' : undefined}
              >
                {row.white.san}
              </span>
              <span
                className={`move-san ${
                  row.black && row.blackIndex === lastIndex ? 'is-last' : ''
                }`}
                aria-current={
                  row.black && row.blackIndex === lastIndex ? 'true' : undefined
                }
              >
                {row.black ? row.black.san : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
