import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Piece from './Piece.jsx';
import { otherColor, sqName } from '../engine/superchess/index.js';

const FX_LIFETIME_MS = 1500;
const ORB_DELAY_MS = 70;

function reducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function squareAnchor(square) {
  const el = document.querySelector(
    `.board .square[data-square="${sqName(square)}"]`,
  );
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    size: rect.width,
  };
}

function elixirAnchor(color) {
  const el = document.querySelector(`[data-elixir-color="${color}"]`);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Game-wide capture and elixir effects. Plays only for new forward actions. */
export default function GameFx({ entry, token }) {
  const [items, setItems] = useState([]);
  const lastTokenRef = useRef(token);
  const counterRef = useRef(0);
  const timersRef = useRef(new Set());

  useEffect(() => {
    const previous = lastTokenRef.current;
    lastTokenRef.current = token;
    // Undo, review, and a new game do not play effects.
    if (token !== previous + 1) {
      // A rollback (undo, new game) also clears any effect still on screen.
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
      setItems((current) => (current.length === 0 ? current : []));
      return;
    }
    if (!entry || reducedMotion()) return;
    const destroyed = entry.destroyed ?? [];
    if (destroyed.length === 0) return;

    const actor = entry.color;
    const opponent = otherColor(actor);
    const spawned = [];
    for (const d of destroyed) {
      const from = squareAnchor(d.square);
      if (!from) continue;
      const recipient = d.color === actor ? opponent : actor;
      const target = d.value > 0 ? elixirAnchor(recipient) : null;
      counterRef.current += 1;
      spawned.push({
        id: counterRef.current,
        color: d.color,
        pieceType: d.type,
        mounted: Boolean(d.mounted),
        value: d.value,
        from,
        target,
        own: d.color === actor,
        orbs: d.value > 0 ? Math.min(4, Math.max(1, Math.ceil(d.value / 2))) : 0,
      });
    }
    if (spawned.length === 0) return;

    setItems((current) => [...current, ...spawned]);
    const ids = new Set(spawned.map((item) => item.id));
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      setItems((current) => current.filter((item) => !ids.has(item.id)));
    }, FX_LIFETIME_MS);
    timersRef.current.add(timer);
  }, [entry, token]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  if (typeof document === 'undefined' || items.length === 0) return null;

  return createPortal(
    <div className="fx-layer" aria-hidden="true">
      {items.map((item) => {
        const dx = item.target ? item.target.x - item.from.x : 0;
        const dy = item.target ? item.target.y - item.from.y : -70;
        return (
          <div
            key={item.id}
            className={`fx-capture${item.own ? ' is-own' : ''}`}
            style={{ '--fx-size': `${item.from.size}px` }}
          >
            <span
              className="fx-burst"
              style={{ left: item.from.x, top: item.from.y }}
            />
            <span
              className="fx-victim"
              style={{ left: item.from.x, top: item.from.y }}
            >
              <Piece color={item.color} type={item.pieceType} />
              {item.mounted && (
                <span className="fx-ride-pawn">
                  <Piece color={item.color} type="p" />
                </span>
              )}
            </span>
            {item.value > 0 && (
              <span
                className="fx-value"
                style={{ left: item.from.x, top: item.from.y }}
              >
                +{item.value}
              </span>
            )}
            {item.target &&
              Array.from({ length: item.orbs }, (_, index) => (
                <span
                  key={index}
                  className="fx-elixir"
                  style={{
                    left: item.from.x,
                    top: item.from.y,
                    '--fx-dx': `${dx}px`,
                    '--fx-dy': `${dy}px`,
                    animationDelay: `${120 + index * ORB_DELAY_MS}ms`,
                  }}
                />
              ))}
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
