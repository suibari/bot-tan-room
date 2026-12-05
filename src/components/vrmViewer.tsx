import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { ViewerContext } from "../features/vrmViewer/viewerContext";
import { buildUrl } from "@/utils/buildUrl";

type Props = {
  onClickCharacter?: () => void;
  isVisible?: boolean;
  /** なでなでを受け付けるか（発話中などは false） */
  patEnabled?: boolean;
  /** なでなでが始まった（頭をこすり始めた）とき */
  onPatStart?: () => void;
  /** なでなでが終わった（指・マウスを離した）とき。durationMs はなでていた時間 */
  onPatEnd?: (durationMs: number) => void;
};

// 頭の上でこのピクセル数以上こすったら「なでなで」開始（タップと区別する）
const PAT_START_DISTANCE = 24;
// タップ判定の最大移動距離
const TAP_MAX_DISTANCE = 5;
// なでなで中にハートを出す間隔（こすった距離 px ごと）
const PAT_HEART_DISTANCE = 220;

type Heart = { id: number; x: number; y: number; dx: number; size: number };

type PointerState = {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  onHead: boolean;
  rubDistance: number;
  heartDistance: number;
  patting: boolean;
  patStartedAt: number;
};

export default function VrmViewer({
  onClickCharacter,
  isVisible,
  patEnabled = true,
  onPatStart,
  onPatEnd,
}: Props) {
  const { viewer } = useContext(ViewerContext);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const pointerRef = useRef<PointerState | null>(null);
  const heartIdRef = useRef(0);

  const canvasRef = useCallback(
    (canvas: HTMLCanvasElement) => {
      if (canvas) {
        viewer.setup(canvas);
        const load = async () => {
          await viewer.loadVrm(buildUrl("/api/vrm"));
          setIsLoaded(true);
        };
        load();
      }
    },
    [viewer]
  );

  const spawnHearts = useCallback(
    (count: number) => {
      const head = viewer.getHeadTopScreenPosition();
      if (!head) return;
      const newHearts: Heart[] = Array.from({ length: count }, () => ({
        id: heartIdRef.current++,
        x: head.x + (Math.random() - 0.5) * 80,
        y: head.y - Math.random() * 20,
        dx: (Math.random() - 0.5) * 80,
        size: 18 + Math.random() * 14,
      }));
      setHearts((prev) => [...prev, ...newHearts]);
      const ids = new Set(newHearts.map((h) => h.id));
      setTimeout(() => setHearts((prev) => prev.filter((h) => !ids.has(h.id))), 1300);
    },
    [viewer]
  );

  const endPat = useCallback(
    (state: PointerState, completed: boolean) => {
      if (!state.patting) return;
      state.patting = false;
      viewer.setPatInput(false);
      const duration = performance.now() - state.patStartedAt;
      if (completed) spawnHearts(5);
      onPatEnd?.(completed ? duration : 0);
    },
    [viewer, spawnHearts, onPatEnd]
  );

  // なでなで不可になったら（発話開始など）即座に解除
  useEffect(() => {
    if (!patEnabled && pointerRef.current?.patting) {
      endPat(pointerRef.current, false);
    }
  }, [patEnabled, endPat]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current) return; // マルチタッチは最初の1本のみ扱う
    const onHead = patEnabled && viewer.hitTestHead(e.clientX, e.clientY);
    pointerRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      onHead,
      rubDistance: 0,
      heartDistance: 0,
      patting: false,
      patStartedAt: 0,
    };
    if (onHead) {
      // 頭から指がはみ出してもなでなでを継続できるようにキャプチャする
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // キャプチャできなくてもなでなで自体は継続できる
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = pointerRef.current;
    if (!state || state.id !== e.pointerId || !state.onHead) return;

    const step = Math.hypot(e.clientX - state.lastX, e.clientY - state.lastY);
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.rubDistance += step;

    if (!state.patting && patEnabled && state.rubDistance >= PAT_START_DISTANCE) {
      state.patting = true;
      state.patStartedAt = performance.now();
      onPatStart?.();
    }

    if (state.patting) {
      const rel = viewer.getHeadRelativePointer(e.clientX, e.clientY);
      viewer.setPatInput(true, rel?.x ?? 0, rel?.y ?? 0);
      state.heartDistance += step;
      if (state.heartDistance >= PAT_HEART_DISTANCE) {
        state.heartDistance = 0;
        spawnHearts(1);
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = pointerRef.current;
    if (!state || state.id !== e.pointerId) return;
    pointerRef.current = null;

    if (state.patting) {
      endPat(state, !cancelled);
      return;
    }
    if (cancelled) return;

    // ポインタの移動距離が小さければクリック（タップ）と判定
    const distance = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
    if (distance < TAP_MAX_DISTANCE) {
      // Raycast を用いて3D空間上のモデルとの交差を判定
      const isHit = viewer.handleRaycast(e.clientX, e.clientY);
      if (isHit && onClickCharacter) {
        onClickCharacter();
      }
    }
  };

  return (
    <div
      className={`absolute top-0 left-0 w-screen h-[100svh] z-0 transition-opacity duration-1000 ease-in-out ${
        isLoaded && isVisible !== false ? "opacity-100" : "opacity-0"
      }`}
      style={{ touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
    >
      <canvas ref={canvasRef} className={"h-full w-full"}></canvas>
      {hearts.map((h) => (
        <span
          key={h.id}
          aria-hidden
          className="pointer-events-none absolute select-none"
          style={{
            left: h.x,
            top: h.y,
            fontSize: h.size,
            color: "#ff6fa5",
            textShadow: "0 0 4px rgba(255,255,255,0.8)",
            animation: "patHeart 1.2s ease-out forwards",
            ["--pat-dx" as string]: `${h.dx}px`,
          }}
        >
          ♥
        </span>
      ))}
    </div>
  );
}
