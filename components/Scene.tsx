import type { CSSProperties } from "react";

interface SceneProps {
  camera?: string;
  alert?: boolean;
}

/** Licensed, prerecorded photography. No AI boxes or live status are baked into images. */
export default function Scene({ camera = "CAM-01" }: SceneProps) {
  const match = camera.match(/(?:CAM-|Камера\s*)0?([1-9]|10)(?:\D|$)/iu);
  const number = match ? Number(match[1]) : 0;
  if (!number) return <div className="sv-demo-photo-missing">Демонстрационное фото для этой камеры не назначено</div>;
  const style: CSSProperties = { width: "100%", height: "100%", objectFit: "cover", display: "block" };
  return <img
    src={`/scenes/camera-${String(number).padStart(2, "0")}.webp`}
    alt={`Архивное демонстрационное фото камеры CAM-${String(number).padStart(2, "0")}`}
    width={1200}
    height={675}
    loading="lazy"
    decoding="async"
    style={style}
    draggable={false}
  />;
}
