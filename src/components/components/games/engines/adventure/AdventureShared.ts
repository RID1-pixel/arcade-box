import { GameId } from '../../../../types';

export const ADV_W = 340;
export const ADV_H = 380;

export interface AdventureEngineProps {
  gameId: GameId;
}

export function setupAdventureCanvas(canvas: HTMLCanvasElement, w = ADV_W, h = ADV_H): CanvasRenderingContext2D | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export function getLobbyRivalColors(role: 'host' | 'guest') {
  // Host is Blue; Guest is Red. So Host sees Red rival, Guest sees Blue rival.
  return role === 'guest'
    ? { fill: '#38BDF8', stroke: '#2563EB', light: '#BAE6FD', bg: 'rgba(37,99,235,0.85)' }
    : { fill: '#FB7185', stroke: '#E11D48', light: '#FECDD3', bg: 'rgba(225,29,72,0.85)' };
}

export type RivalShape = 'arrow' | 'orb' | 'knight' | 'ship' | 'sub';

export function drawLobbyRivalMarker(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  role: 'host' | 'guest',
  name: string,
  opts?: {
    angle?: number;
    shape?: RivalShape;
    viewTop?: number;
    viewHeight?: number;
    alpha?: number;
  }
) {
  const col = getLobbyRivalColors(role);
  const label = (name || 'RIVAL').slice(0, 8).toUpperCase();
  const shape = opts?.shape ?? 'orb';

  if (opts?.viewTop !== undefined && opts?.viewHeight !== undefined) {
    const top = opts.viewTop;
    const bot = top + opts.viewHeight;
    if (ry < top + 10) {
      ctx.save();
      ctx.fillStyle = col.bg;
      ctx.beginPath();
      ctx.roundRect(Math.max(8, Math.min(ADV_W - 68, rx - 30)), top + 8, 60, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`▲ ${label}`, Math.max(38, Math.min(ADV_W - 38, rx)), top + 16);
      ctx.restore();
      return;
    }
    if (ry > bot - 10) {
      ctx.save();
      ctx.fillStyle = col.bg;
      ctx.beginPath();
      ctx.roundRect(Math.max(8, Math.min(ADV_W - 68, rx - 30)), bot - 24, 60, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`▼ ${label}`, Math.max(38, Math.min(ADV_W - 38, rx)), bot - 16);
      ctx.restore();
      return;
    }
  }

  ctx.save();
  ctx.globalAlpha = opts?.alpha ?? 0.8;
  ctx.translate(rx, ry);

  ctx.save();
  if (opts?.angle !== undefined) ctx.rotate(opts.angle);

  if (shape === 'arrow') {
    ctx.fillStyle = col.fill;
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'ship') {
    ctx.fillStyle = col.fill;
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-12, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col.light;
    ctx.fillRect(-2, -7, 4, 14);
  } else if (shape === 'sub') {
    ctx.fillStyle = col.fill;
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5, -13, 9, 5);
    ctx.fillStyle = col.light;
    ctx.beginPath();
    ctx.arc(8, -1, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'knight') {
    ctx.fillStyle = col.fill;
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -12, 16, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col.light;
    ctx.beginPath();
    ctx.roundRect(-6, -24, 12, 12, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = col.fill;
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Name badge above rival
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = col.bg;
  ctx.beginPath();
  ctx.roundRect(-24, -27, 48, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 7.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -21);
  ctx.restore();
}
