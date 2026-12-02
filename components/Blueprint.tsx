/** Axonometric drawing of the monitored production hall. */
export default function Blueprint() {
  const s = (x: number, y: number, z: number) =>
    [185 + x * 0.88 - y * 0.76, 104 + x * 0.32 + y * 0.48 - z].join(",");
  const poly = (points: number[][]) =>
    points.map((p) => s(p[0], p[1], p[2])).join(" ");
  const block = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    key: string,
  ) => (
    <g key={key} stroke="#8ab7ff" strokeWidth="1.15" strokeLinejoin="round">
      <polygon
        points={poly([
          [x, y + d, 0],
          [x + w, y + d, 0],
          [x + w, y + d, h],
          [x, y + d, h],
        ])}
        fill="#275baf"
      />
      <polygon
        points={poly([
          [x + w, y, 0],
          [x + w, y + d, 0],
          [x + w, y + d, h],
          [x + w, y, h],
        ])}
        fill="#123d92"
      />
      <polygon
        points={poly([
          [x, y, h],
          [x + w, y, h],
          [x + w, y + d, h],
          [x, y + d, h],
        ])}
        fill="#5788d2"
      />
      {Array.from({ length: Math.floor(w / 10) }, (_, i) => (
        <polyline
          key={i}
          points={poly([
            [x + i * 10 + 3, y, h],
            [x + i * 10 + 3, y + d, h],
            [x + i * 10 + 3, y + d, 0],
          ])}
          fill="none"
          opacity=".58"
          strokeWidth=".7"
        />
      ))}
    </g>
  );
  return (
    <svg
      className="blueprint"
      viewBox="0 0 470 190"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <pattern id="grid" width="36" height="20" patternUnits="userSpaceOnUse">
          <path
            d="m0 0 36 20m0-20L0 20"
            stroke="#8cb8fc"
            strokeOpacity=".16"
            strokeWidth=".65"
          />
        </pattern>
        <radialGradient id="glow">
          <stop stopColor="#5c9fff" stopOpacity=".52" />
          <stop offset="1" stopColor="#2b67d8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="470" height="190" fill="url(#grid)" />
      <ellipse cx="260" cy="106" rx="198" ry="92" fill="url(#glow)" />
      <g transform="translate(15 -21)">
        <polygon
          points={poly([
            [-64, -32, 0],
            [175, -32, 0],
            [175, 88, 0],
            [-64, 88, 0],
          ])}
          stroke="#9fcaff"
          fill="#3472cc"
          fillOpacity=".42"
        />
        {block(-43, -14, 68, 31, 34, "a")}
        {block(44, -18, 42, 29, 53, "tower")}
        {block(93, -13, 45, 33, 26, "dock")}
        {block(0, 20, 126, 49, 41, "hall")}
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <polygon
              points={poly([
                [i * 42, 20, 41],
                [i * 42 + 13, 20, 52],
                [i * 42 + 42, 20, 41],
                [i * 42 + 42, 69, 41],
                [i * 42 + 13, 69, 52],
                [i * 42, 69, 41],
              ])}
              fill="#4d83cc"
              stroke="#a6cfff"
            />
            <polyline
              points={poly([
                [i * 42 + 13, 20, 52],
                [i * 42 + 13, 69, 52],
              ])}
              stroke="#c1dfff"
            />
          </g>
        ))}
        {[-24, -5].map((x) => (
          <g key={x} stroke="#b3d4ff">
            <path
              d={"M" + s(x, 5, 34) + " l0,-44 q3,-2 6,1 l0,44"}
              fill="#467fcc"
            />
            <ellipse
              cx={Number(s(x, 5, 78).split(",")[0]) + 3}
              cy={Number(s(x, 5, 78).split(",")[1])}
              rx="3.3"
              ry="1.5"
            />
          </g>
        ))}
        {[
          [48, 44],
          [117, 15],
          [-25, 12],
        ].map(([x, y], i) => (
          <g key={i} transform={"translate(" + s(x, y, 54) + ")"}>
            <circle r="8" fill="#36e5df" fillOpacity=".18" />
            <circle r="3" fill="#66fff1" />
            <path d="M0 -7v-13h16" stroke="#a3e6fb" />
          </g>
        ))}
      </g>
    </svg>
  );
}
