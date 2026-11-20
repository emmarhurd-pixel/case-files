"use client";

import { BaseEdge, EdgeLabelRenderer, type EdgeProps, type Edge } from "@xyflow/react";

export type StringEdge = Edge<{ theory: string }, "string">;

// Red string that sags under its own weight instead of running straight.
// A quadratic curve's midpoint sits halfway between the endpoints'
// midpoint and the control point, so the control point is pushed down
// by 2x the sag we want.
export default function RedStringEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<StringEdge>) {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const length = Math.hypot(dx, dy);
  const sag = Math.min(90, length * 0.12);

  const midX = (sourceX + targetX) / 2;
  const midY = (sourceY + targetY) / 2;
  const ctrlY = midY + sag * 2;
  const path = `M ${sourceX},${sourceY} Q ${midX},${ctrlY} ${targetX},${targetY}`;

  // Where the string actually hangs lowest, for the theory tag
  const tagY = midY + sag;
  const hasTheory = Boolean(data?.theory?.trim());

  return (
    <>
      <BaseEdge id={id} path={path} className="red-string" interactionWidth={18} />
      {hasTheory && (
        <EdgeLabelRenderer>
          <div
            className="string-tag"
            style={{ transform: `translate(-50%, -20%) translate(${midX}px, ${tagY}px) rotate(-4deg)` }}
          >
            THEORY
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
