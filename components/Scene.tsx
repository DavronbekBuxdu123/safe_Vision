import type { CSSProperties } from "react";

interface SceneProps {
  camera?: string;
  alert?: boolean;
}

/** The label and its target are baked into the same synthetic frame so they crop together. */
export default function Scene({
  camera = "CAM-01",
  alert = false,
}: SceneProps) {
  const number = Number(camera.match(/(?:^|\D)0?([1-4])$/u)?.[1] ?? 1);
  const style: CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
  };
  return (
    <img
      src={`/scenes/${alert ? "incident" : "camera"}-${number}.jpg`}
      alt={
        alert
          ? "Демонстрационный кадр цеха с разметкой средств защиты"
          : "Демонстрационный вид производственного цеха"
      }
      width={1200}
      height={675}
      style={style}
      draggable={false}
    />
  );
}
