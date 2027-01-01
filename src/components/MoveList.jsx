import { useEffect, useRef } from 'react';
import { elixirNote } from '../lib/chessView.js';

function buildRows(history) {
  const rows = [];
  let row = null;
  for (let index = 0; index < history.length; index += 1) {
    const entry = history[index];
    if (!row) row = { number: rows.length + 1, white: [], black: [] };
    const isInfo = entry.label === 'Divine Intervention';
    const cellKey = entry.color === 'w' ? 'white' : 'black';
    // A new turn starts when the same side acts twice, unless the first entry
    // was Divine Intervention (it does not end the turn).
    const existing = row[cellKey];
    if (existing.length > 0 && !existing[existing.length - 1].info) {
      rows.push(row);
      row = { number: rows.length + 1, white: [], black: [] };
    }
    row[cellKey].push({ ...entry, index, info: isInfo });
    if (entry.color === 'b' && !isInfo) {
      rows.push(row);
      row = null;
    }
  }
  if (row && (row.white.length > 0 || row.black.length > 0)) rows.push(row);
  return rows;
}

function Cell({ entries, lastIndex }) {
  if (!entries || entries.length === 0) return <span className="move-cell" />;
  return (
    <span className="move-cell">
      {entries.map((entry) => {
        const note = elixirNote(entry);
        const classes = ['move-san'];
        if (entry.index === lastIndex) classes.push('is-last');
        if (entry.info) classes.push('is-info');
        else if (entry.kind === 'super') classes.push('is-super');
        else if (entry.kind === 'dismount') classes.push('is-dismount');
        else if (entry.kind === 'pass') classes.push('is-pass');
        return (
          <span
            key={entry.index}
            className={classes.join(' ')}
            title={entry.detail || entry.label}
            aria-current={entry.index === lastIndex ? 'true' : undefined}
          >
            <span className="move-main">{entry.label}</span>
            {note && (
              <span
                className={`move-elixir ${entry.elixirDelta > 0 ? 'is-gain' : 'is-spend'}`}
              >
                {note}
              </span>
            )}
            {entry.destroyed?.length > 0 && (
              <span className="move-detail">{entry.detail}</span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export default function MoveList({ history }) {
  const scrollRef = useRef(null);
  const lastIndex = history.length - 1;

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [history.length]);

  const rows = buildRows(history);

  return (
    <div className="moves-scroll" ref={scrollRef}>
      {rows.length === 0 ? (
        <div className="moves-empty">
          <span className="moves-empty-glyph" aria-hidden="true">
            ♞
          </span>
          <p>No actions yet.</p>
          <span>Moves and supermoves will appear here.</span>
        </div>
      ) : (
        <div className="moves-table">
          {rows.map((row) => (
            <div className="move-row" key={row.number}>
              <span className="move-number">{row.number}.</span>
              <Cell entries={row.white} lastIndex={lastIndex} />
              <Cell entries={row.black} lastIndex={lastIndex} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
