import type { FrameLandmarks, Vec3 } from '../types/asl';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function drawHand(
  ctx: CanvasRenderingContext2D,
  hand: Vec3[],
  width: number,
  height: number,
  strokeColor: string,
  fillColor: string,
  label: string,
): void {
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(hand[a][0] * width, hand[a][1] * height);
    ctx.lineTo(hand[b][0] * width, hand[b][1] * height);
  }
  ctx.stroke();

  ctx.fillStyle = fillColor;
  for (let i = 0; i < hand.length; i++) {
    const r = i === 0 || i === 4 || i === 8 || i === 12 || i === 16 || i === 20 ? 4.2 : 2.8;
    ctx.beginPath();
    ctx.arc(hand[i][0] * width, hand[i][1] * height, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw crisp L / R tag near wrist (counter-mirrored by CSS transform if canvas is mirrored)
  const wx = hand[0][0] * width;
  const wy = hand[0][1] * height;
  ctx.save();
  ctx.translate(wx, wy + 16);
  ctx.scale(-1, 1);
  ctx.fillStyle = strokeColor;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export function renderLandmarkOverlay(
  canvas: HTMLCanvasElement,
  frame: FrameLandmarks | null,
  isSampleReplay = false,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  if (isSampleReplay) {
    ctx.fillStyle = '#181C20';
    ctx.fillRect(0, 0, width, height);
  }

  if (!frame) return;

  // Draw subtle upper-body shoulder anchor line
  if (frame.leftShoulder && frame.rightShoulder) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(frame.leftShoulder[0] * width, frame.leftShoulder[1] * height);
    ctx.lineTo(frame.rightShoulder[0] * width, frame.rightShoulder[1] * height);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (frame.nose) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(frame.nose[0] * width, frame.nose[1] * height, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distinct accessible colors for Left Hand (Deep Teal) vs Right Hand (Warm Amber)
  if (frame.leftHand) {
    drawHand(ctx, frame.leftHand, width, height, '#19A0A0', '#E0F7F7', 'L');
  }
  if (frame.rightHand) {
    drawHand(ctx, frame.rightHand, width, height, '#E89B2D', '#FFF3DF', 'R');
  }
}
