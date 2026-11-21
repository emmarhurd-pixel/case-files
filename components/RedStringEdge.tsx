"use client";

import {
  EdgeLabelRenderer,
  type ConnectionLineComponentProps,
  type EdgeProps,
  type Edge,
} from "@xyflow/react";

// "string" = a red string of theory (saved); "reference" = a dotted thread
// drawn automatically when one note links to another with [[Title]]
export type StringEdge = Edge<{ theory: string }, "string" | "reference">;

type Pt = { x: number; y: number };

const PIN_RADIUS = 8; // matches the 16px pin in globals.css

// Point on a quadratic curve at t (0..1)
const at = (p0: Pt, c: Pt, p1: Pt, t: number): Pt => ({
  x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x,
  y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y,
});

// The piece of a quadratic curve between t=a and t=b, as its own curve
function slice(p0: Pt, c: Pt, p1: Pt, a: number, b: number) {
  const start = at(p0, c, p1, a);
  const end = at(p0, c, p1, b);
  const ctrl = {
    x: (1 - a) * (1 - b) * p0.x + ((1 - a) * b + a * (1 - b)) * c.x + a * b * p1.x,
    y: (1 - a) * (1 - b) * p0.y + ((1 - a) * b + a * (1 - b)) * c.y + a * b * p1.y,
  };
  return `M ${start.x},${start.y} Q ${ctrl.x},${ctrl.y} ${end.x},${end.y}`;
}

// Shine for the pin heads. Every copy is identical, so duplicates are harmless.
function PinShine() {
  return (
    <defs>
      <radialGradient id="pin-shine" cx="35%" cy="35%" r="65%">
        <stop offset="0%" stopColor="#ffb3ab" stopOpacity="0.95" />
        <stop offset="45%" stopColor="#ff8a80" stopOpacity="0" />
        <stop offset="100%" stopColor="#5c0b0b" stopOpacity="0.55" />
      </radialGradient>
    </defs>
  );
}

// A pin head drawn on top of the string, so the string looks like it is
// wrapped around the pin instead of lying over it.
function PinHead({ x, y }: Pt) {
  return (
    <g className="string-pin" transform={`translate(${x} ${y})`}>
      <ellipse cx="2" cy="4" rx="8" ry="6" fill="rgba(0,0,0,0.35)" />
      <circle r="8" fill="var(--pin)" />
      <circle r="8" fill="url(#pin-shine)" />
    </g>
  );
}

// The hanging curve between two points. A quadratic curve's lowest point
// sits halfway between the endpoints' midpoint and the control point,
// so the control point is pushed down by twice the sag we want.
function hang(p0: Pt, p1: Pt, slack = 0.1) {
  const length = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const sag = Math.min(70, length * slack);
  const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
  const ctrl = { x: mid.x, y: mid.y + sag * 2 };
  return {
    path: `M ${p0.x},${p0.y} Q ${ctrl.x},${ctrl.y} ${p1.x},${p1.y}`,
    ctrl,
    length,
    low: { x: mid.x, y: mid.y + sag },
  };
}

// Center of a pin, from its card's position and the pin's spot on the card
function pinCenter(card: Pt, pin: { x: number; y: number; width?: number | null; height?: number | null }): Pt {
  return { x: card.x + pin.x + (pin.width ?? 0) / 2, y: card.y + pin.y + (pin.height ?? 0) / 2 };
}

// The string while it's being dragged from a pin to the cursor, drawn the
// same way as the finished strings (React Flow's own drag line is a
// different-looking curve).
export function DraggingString({ fromNode, fromHandle, toX, toY }: ConnectionLineComponentProps) {
  // The start comes from where the pin really sits on its card
  const p0 = pinCenter(fromNode.internals.positionAbsolute, fromHandle);
  // The end is the cursor, or the center of the pin it has snapped onto
  // (unlike finished strings, React Flow already gives the center here)
  const p1 = { x: toX, y: toY };
  const { path } = hang(p0, p1);
  return (
    <g>
      <path d={path} className="string-shadow" />
      <path d={path} className="string dragging" />
      <PinHead {...p0} />
      <PinShine />
    </g>
  );
}

// Dotted thread between two cards whose notes reference each other.
// Thinner, darker and tighter than red string, and not clickable.
export function ReferenceThread({ sourceX, sourceY, targetX, targetY }: EdgeProps<StringEdge>) {
  const p0 = { x: sourceX, y: sourceY + PIN_RADIUS };
  const p1 = { x: targetX, y: targetY + PIN_RADIUS };
  const { path } = hang(p0, p1, 0.04);
  return (
    <>
      <path d={path} className="ref-thread" />
      <PinHead {...p0} />
      <PinHead {...p1} />
      <PinShine />
    </>
  );
}

// Red string that hangs between two push pins and drapes over the cards.
export default function RedStringEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  selected,
  data,
}: EdgeProps<StringEdge>) {
  // React Flow gives the top edge of each pin; move down to its center
  const p0 = { x: sourceX, y: sourceY + PIN_RADIUS };
  const p1 = { x: targetX, y: targetY + PIN_RADIUS };
  const { path, ctrl, length, low } = hang(p0, p1);

  // The clickable area stops short of each pin, so the pins underneath
  // can still be grabbed to start a new string.
  const gap = Math.min(0.45, 16 / Math.max(length, 1));
  const clickPath = slice(p0, ctrl, p1, gap, 1 - gap);

  const hasTheory = Boolean(data?.theory?.trim());

  return (
    <>
      {/* soft shadow the string casts on the board */}
      <path d={path} className="string-shadow" />
      <path d={path} className={`string ${selected ? "selected" : ""}`} />
      <path d={clickPath} className="string-hit" />
      <PinHead {...p0} />
      <PinHead {...p1} />

      {hasTheory && (
        <EdgeLabelRenderer>
          <div
            className="string-tag"
            style={{ transform: `translate(-50%, -10%) translate(${low.x}px, ${low.y}px) rotate(-4deg)` }}
          >
            THEORY
          </div>
        </EdgeLabelRenderer>
      )}
      <PinShine />
    </>
  );
}

// Used by the board so new and loaded strings both sit above the cards
export const STRING_Z = 2000;
