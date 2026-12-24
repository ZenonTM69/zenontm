import Logo from "./Logo";

// the Z from the logo (same shape as Logo.tsx), used for the raised 3D letter in the middle
const Z_POINTS = "11,14 43,14 43,22 22,42 43,42 43,50 11,50 11,42 32,22 11,22";
const Z_LAYERS = 9;

// The logo tile has rounded corners (radius r = 3/64 of its size), so the block's edge wraps
// round each corner as a curve of thin strips. ax/ay = which side of the block the corner is on
// (0 or 1 × size); bx/by = where on the curve this strip sits (× r); rot = which way it faces.
const SEGS = 5;
const CORNERS = [
  { ax: 0, ay: 0, cx: 1, cy: 1, from: 180 }, // top-left
  { ax: 1, ay: 0, cx: -1, cy: 1, from: 270 }, // top-right
  { ax: 1, ay: 1, cx: -1, cy: -1, from: 0 }, // bottom-right
  { ax: 0, ay: 1, cx: 1, cy: -1, from: 90 }, // bottom-left
].flatMap((c) =>
  Array.from({ length: SEGS }, (_, s) => {
    const deg = c.from + ((s + 0.5) / SEGS) * 90;
    const t = (deg * Math.PI) / 180;
    return { ax: c.ax, ay: c.ay, bx: c.cx + Math.cos(t), by: c.cy + Math.sin(t), rot: deg + 90 };
  })
);

// The ZTM logo as a solid 3D block, spinning, with the Z raised off both faces.
export function CoreBlock() {
  return (
    <div className="orbit-core" aria-hidden="true">
      <span className="oc-glow" />
      <span className="oc-shadow" />
      <div className="oc-tilt">
        <div className="oc-block">
          <span className="oc-face oc-front"><Logo size={64} /></span>
          <span className="oc-face oc-back"><Logo size={64} /></span>
          <span className="oc-side oc-right" />
          <span className="oc-side oc-left" />
          <span className="oc-side oc-top" />
          <span className="oc-side oc-bottom" />
          {/* rounded corners: each corner of the edge is a curve made of thin strips */}
          {CORNERS.map((c, k) => (
            <span
              key={k}
              className="oc-corner"
              style={{
                left: `calc(var(--S) * ${c.ax} + var(--r) * ${c.bx.toFixed(4)} - var(--seg) / 2)`,
                top: `calc(var(--S) * ${c.ay} + var(--r) * ${c.by.toFixed(4)} - var(--D) / 2)`,
                transform: `rotateZ(${c.rot.toFixed(2)}deg) rotateX(90deg)`,
              }}
            />
          ))}
          {/* raised Z on BOTH faces, so it has the same depth from the back */}
          {["front", "back"].map((side) =>
            Array.from({ length: Z_LAYERS }, (_, i) => (
              <svg key={`${side}${i}`} className={`oc-z oc-z-${side}${i === Z_LAYERS - 1 ? " is-top" : ""}`} viewBox="0 0 64 64" style={{ ["--i" as string]: i + 1 }}>
                <polygon points={Z_POINTS} />
              </svg>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
