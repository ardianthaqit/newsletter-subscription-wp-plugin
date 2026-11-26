import React, {createContext, useContext} from 'react';
import {noise1} from '../lib/random';

export type CameraState = {
  x: number;
  y: number;
  zoom: number;
  rot: number; // degrees (dutch angle)
  shake?: number; // handheld amplitude in px
};

export const W = 1920;
export const H = 1080;

const CamCtx = createContext<{cam: CameraState; frame: number}>({
  cam: {x: 0, y: 0, zoom: 1, rot: 0},
  frame: 0,
});

/** Adds a subtle organic "operator" drift so locked shots never feel like static slides. */
export const withHandheld = (cam: CameraState, frame: number): CameraState => {
  const a = cam.shake ?? 2.5;
  return {
    ...cam,
    x: cam.x + noise1(frame / 45, 3) * a,
    y: cam.y + noise1(frame / 52, 9) * a * 0.7,
    rot: cam.rot + noise1(frame / 70, 21) * a * 0.04,
  };
};

export const Camera: React.FC<{cam: CameraState; frame: number; children: React.ReactNode}> = ({
  cam,
  frame,
  children,
}) => {
  const c = withHandheld(cam, frame);
  return (
    <CamCtx.Provider value={{cam: c, frame}}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        style={{position: 'absolute', inset: 0}}
        shapeRendering="geometricPrecision"
      >
        {children}
      </svg>
    </CamCtx.Provider>
  );
};

export const useCamera = () => useContext(CamCtx);

/**
 * A parallax plane. depth=1 is the action plane (characters). depth>1 recedes
 * (moves & zooms less); depth<1 is foreground (moves & zooms more).
 * depth=Infinity is pinned to the screen (skies).
 */
export const Layer: React.FC<{depth: number; children: React.ReactNode; opacity?: number}> = ({
  depth,
  children,
  opacity,
}) => {
  const {cam} = useCamera();
  if (depth === Infinity) {
    // screen-pinned (authored in screen coordinates), only follows the dutch angle
    return (
      <g opacity={opacity} transform={`rotate(${cam.rot} ${W / 2} ${H / 2})`}>
        {children}
      </g>
    );
  }
  const f = 1 / depth;
  const s = 1 + (cam.zoom - 1) * f;
  return (
    <g
      opacity={opacity}
      transform={`translate(${W / 2} ${H / 2}) rotate(${cam.rot}) scale(${s}) translate(${-cam.x * f} ${-cam.y * f})`}
    >
      {children}
    </g>
  );
};

/** Screen-space overlay group (no camera transform). */
export const Screen: React.FC<{children: React.ReactNode}> = ({children}) => <g>{children}</g>;
