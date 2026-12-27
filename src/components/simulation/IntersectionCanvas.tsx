import { useEffect, useRef } from 'react';
import type { TrafficEnvironment } from '../../engine/trafficEnvironment';
import {
  INTERSECTION_CENTER,
  INTERSECTION_HALF,
  STOP_LINE_POS,
  WORLD_LENGTH,
} from '../../engine/vehicle';
import type { Direction, SignalState, ThemeMode } from '../../types/index';

interface IntersectionCanvasProps {
  envRef: { readonly current: TrafficEnvironment };
  renderTick?: number;
  theme?: ThemeMode;
  compact?: boolean;
  label?: string;
  testId?: string;
  className?: string;
}

function getLampColor(
  axis: 'NS' | 'EW',
  signalState: SignalState
): { red: boolean; yellow: boolean; green: boolean } {
  if (axis === 'NS') {
    return {
      green: signalState === 'NS_GREEN',
      yellow: signalState === 'NS_YELLOW',
      red: signalState !== 'NS_GREEN' && signalState !== 'NS_YELLOW',
    };
  }
  return {
    green: signalState === 'EW_GREEN',
    yellow: signalState === 'EW_YELLOW',
    red: signalState !== 'EW_GREEN' && signalState !== 'EW_YELLOW',
  };
}

/**
 * Layer 3: Pure Read-Only HTML Canvas Renderer for the 4-Way Intersection.
 *
 * Reads actual vehicle positions, speeds, queue lengths, signal state, and timing
 * directly from TrafficEnvironment without mutating simulation state.
 */
export function IntersectionCanvas({
  envRef,
  theme = 'dark',
  compact = false,
  label,
  testId = 'intersection-canvas',
  className = '',
}: IntersectionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(theme);
  const labelRef = useRef(label);
  const compactRef = useRef(compact);

  themeRef.current = theme;
  labelRef.current = label;
  compactRef.current = compact;

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const rect = container.getBoundingClientRect();
      const size = Math.max(240, Math.floor(Math.min(rect.width, rect.height || rect.width)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.floor(size * dpr) || canvas.height !== Math.floor(size * dpr)) {
        canvas.width = Math.floor(size * dpr);
        canvas.height = Math.floor(size * dpr);
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const env = envRef.current;
      const isDark = themeRef.current === 'dark';
      const isBW = themeRef.current === 'bw';
      const scale = size / WORLD_LENGTH;
      const center = INTERSECTION_CENTER * scale;
      const halfBox = INTERSECTION_HALF * scale;
      const roadWidth = halfBox * 2;
      const laneOffset = halfBox * 0.5;
      const stopPos = STOP_LINE_POS * scale;
      const distFromCenterToStop = center - stopPos;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Base urban map canvas
      ctx.fillStyle = isBW ? '#FFFFFF' : isDark ? '#060C14' : '#E5ECF2';
      ctx.fillRect(0, 0, size, size);

      // Subtle cartographic grid in outer quadrants
      if (!isBW) {
        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.035)' : 'rgba(15, 23, 42, 0.045)';
        ctx.lineWidth = 1;
        const step = Math.max(18, Math.round(size / 18));
        ctx.beginPath();
        for (let g = step; g < size; g += step) {
          ctx.moveTo(g + 0.5, 0);
          ctx.lineTo(g + 0.5, size);
          ctx.moveTo(0, g + 0.5);
          ctx.lineTo(size, g + 0.5);
        }
        ctx.stroke();
      }

      // 2. Architectural urban blocks with layered footprints
      const sidewalkExtra = 3.2 * scale;
      const blockPad = sidewalkExtra + 3.2 * scale;
      const blockColor = isBW ? '#F4F4F4' : isDark ? '#0C1623' : '#DCE5EE';
      const blockStroke = isBW ? '#171717' : isDark ? 'rgba(148, 163, 184, 0.11)' : '#CBD5E1';
      const blockInner = isBW ? '#E6E6E6' : isDark ? '#101E2E' : '#CFD9E4';
      const blockInnerStroke = isBW
        ? 'rgba(0,0,0,0.18)'
        : isDark
          ? 'rgba(20, 184, 166, 0.085)'
          : 'rgba(15, 118, 110, 0.12)';
      const blockSize = center - halfBox - blockPad * 2 + sidewalkExtra;

      const qStartLeft = 6 * scale;
      const qStartRight = center + halfBox + blockPad;
      const qSpan = Math.max(0, center - halfBox - blockPad - qStartLeft);
      const qSpanRight = Math.max(0, size - qStartLeft - qStartRight);

      const quadrants: Array<[number, number, number, number]> = [
        [qStartLeft, qStartLeft, qSpan, qSpan],
        [qStartRight, qStartLeft, qSpanRight, qSpan],
        [qStartLeft, qStartRight, qSpan, qSpanRight],
        [qStartRight, qStartRight, qSpanRight, qSpanRight],
      ];

      if (blockSize > 16) {
        for (const [qx, qy, qw, qh] of quadrants) {
          if (qw < 16 || qh < 16) continue;
          ctx.fillStyle = blockColor;
          ctx.strokeStyle = blockStroke;
          ctx.lineWidth = isBW ? 1.1 : 1;
          roundRect(ctx, qx, qy, qw, qh, 8);
          ctx.fill();
          ctx.stroke();

          // Soft inner parcel footprints (leaving outer edge uncluttered for labels)
          const pad = Math.min(qw, qh) * 0.15;
          const innerW = qw * 0.34;
          const innerH = qh * 0.28;
          ctx.fillStyle = blockInner;
          roundRect(ctx, qx + pad, qy + pad + (compactRef.current ? 4 : 6), innerW, innerH, 3);
          ctx.fill();
          roundRect(
            ctx,
            qx + qw - pad - innerW * 0.88,
            qy + pad + (compactRef.current ? 4 : 6),
            innerW * 0.88,
            innerH * 1.18,
            3
          );
          ctx.fill();
          roundRect(ctx, qx + pad, qy + qh - pad - innerH * 0.95, innerW * 1.25, innerH * 0.95, 3);
          ctx.fill();

          if (!compactRef.current) {
            ctx.strokeStyle = blockInnerStroke;
            ctx.lineWidth = 1;
            roundRect(
              ctx,
              qx + qw - pad - innerW * 0.82,
              qy + qh - pad - innerH * 0.88,
              innerW * 0.82,
              innerH * 0.88,
              3
            );
            ctx.stroke();
          }
        }
      }

      // 3. Sidewalks & double-curb aprons
      ctx.fillStyle = isBW ? '#D4D4D4' : isDark ? '#142233' : '#CBD5E1';
      ctx.fillRect(center - halfBox - sidewalkExtra, 0, roadWidth + sidewalkExtra * 2, size);
      ctx.fillRect(0, center - halfBox - sidewalkExtra, size, roadWidth + sidewalkExtra * 2);

      // Curb edge hairlines
      ctx.strokeStyle = isBW ? '#000000' : isDark ? 'rgba(148, 163, 184, 0.22)' : '#94A3B8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      // Left & right vertical curbs
      ctx.moveTo(center - halfBox, 0);
      ctx.lineTo(center - halfBox, center - halfBox);
      ctx.moveTo(center - halfBox, center + halfBox);
      ctx.lineTo(center - halfBox, size);
      ctx.moveTo(center + halfBox, 0);
      ctx.lineTo(center + halfBox, center - halfBox);
      ctx.moveTo(center + halfBox, center + halfBox);
      ctx.lineTo(center + halfBox, size);
      // Top & bottom horizontal curbs
      ctx.moveTo(0, center - halfBox);
      ctx.lineTo(center - halfBox, center - halfBox);
      ctx.moveTo(center + halfBox, center - halfBox);
      ctx.lineTo(size, center - halfBox);
      ctx.moveTo(0, center + halfBox);
      ctx.lineTo(center - halfBox, center + halfBox);
      ctx.moveTo(center + halfBox, center + halfBox);
      ctx.lineTo(size, center + halfBox);
      ctx.stroke();

      // 4. Asphalt roads with subtle depth
      ctx.fillStyle = isBW ? '#161616' : isDark ? '#182636' : '#334155';
      ctx.fillRect(center - halfBox, 0, roadWidth, size);
      ctx.fillRect(0, center - halfBox, size, roadWidth);

      // Subtle darker wheel-track / lane shading
      ctx.fillStyle = isBW ? '#111111' : isDark ? '#14202E' : '#2C3A4D';
      ctx.fillRect(center - halfBox, center - halfBox, roadWidth, roadWidth);

      // Crisp inner box border guide
      ctx.strokeStyle = isBW
        ? 'rgba(255,255,255,0.22)'
        : isDark
          ? 'rgba(148, 163, 184, 0.14)'
          : 'rgba(241, 245, 249, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(center - halfBox + 0.5, center - halfBox + 0.5, roadWidth - 1, roadWidth - 1);

      // Dashed lane centerlines
      ctx.strokeStyle = isBW
        ? 'rgba(255, 255, 255, 0.72)'
        : isDark
          ? 'rgba(226, 232, 240, 0.26)'
          : 'rgba(241, 245, 249, 0.56)';
      ctx.lineWidth = Math.max(1.1, 0.6 * scale);
      ctx.setLineDash([4.5 * scale, 4.5 * scale]);
      ctx.beginPath();
      ctx.moveTo(center, 0);
      ctx.lineTo(center, center - halfBox - 18 * scale);
      ctx.moveTo(center, center + halfBox + 18 * scale);
      ctx.lineTo(center, size);
      ctx.moveTo(0, center);
      ctx.lineTo(center - halfBox - 18 * scale, center);
      ctx.moveTo(center + halfBox + 18 * scale, center);
      ctx.lineTo(size, center);
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid amber double-line hint near stop lines (white in B&W)
      ctx.strokeStyle = isBW
        ? 'rgba(255, 255, 255, 0.92)'
        : isDark
          ? 'rgba(250, 204, 21, 0.52)'
          : 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = Math.max(1, 0.42 * scale);
      const dblOff = Math.max(1.2, 0.45 * scale);
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(center + side * dblOff, center - halfBox - 18 * scale);
        ctx.lineTo(center + side * dblOff, center - halfBox - 3.6 * scale);
        ctx.moveTo(center + side * dblOff, center + halfBox + 3.6 * scale);
        ctx.lineTo(center + side * dblOff, center + halfBox + 18 * scale);
        ctx.moveTo(center - halfBox - 18 * scale, center + side * dblOff);
        ctx.lineTo(center - halfBox - 3.6 * scale, center + side * dblOff);
        ctx.moveTo(center + halfBox + 3.6 * scale, center + side * dblOff);
        ctx.lineTo(center + halfBox + 18 * scale, center + side * dblOff);
      }
      ctx.stroke();

      // 5. Zebra crossings
      ctx.fillStyle = isBW
        ? 'rgba(255, 255, 255, 0.9)'
        : isDark
          ? 'rgba(226, 232, 240, 0.32)'
          : 'rgba(248, 250, 252, 0.78)';
      const stripeCount = 6;
      const stripeDepth = 2.6 * scale;
      const stripeSpan = (roadWidth - 4 * scale) / (stripeCount * 2 - 1);
      for (let i = 0; i < stripeCount; i += 1) {
        const offset = 2 * scale + i * stripeSpan * 2;
        ctx.fillRect(center - halfBox + offset, center - halfBox - stripeDepth * 1.2, stripeSpan, stripeDepth);
        ctx.fillRect(center - halfBox + offset, center + halfBox + stripeDepth * 0.2, stripeSpan, stripeDepth);
        ctx.fillRect(center - halfBox - stripeDepth * 1.2, center - halfBox + offset, stripeDepth, stripeSpan);
        ctx.fillRect(center + halfBox + stripeDepth * 0.2, center - halfBox + offset, stripeDepth, stripeSpan);
      }

      // 6. Stop lines with soft optical glow (aligned to exact STOP_LINE_POS)
      const nsLamps = getLampColor('NS', env.signal.state);
      const ewLamps = getLampColor('EW', env.signal.state);
      const nsLineColor = isBW
        ? nsLamps.green
          ? '#FFFFFF'
          : nsLamps.yellow
            ? '#D4D4D4'
            : '#525252'
        : nsLamps.green
          ? '#22C55E'
          : nsLamps.yellow
            ? '#FACC15'
            : '#EF4444';
      const ewLineColor = isBW
        ? ewLamps.green
          ? '#FFFFFF'
          : ewLamps.yellow
            ? '#D4D4D4'
            : '#525252'
        : ewLamps.green
          ? '#22C55E'
          : ewLamps.yellow
            ? '#FACC15'
            : '#EF4444';

      const lineW = Math.max(2.2, (isBW ? 1.2 : 1.0) * scale);
      ctx.save();
      if (!isBW && isDark) {
        ctx.shadowBlur = 7;
        ctx.shadowColor = nsLineColor;
      }
      ctx.lineWidth = lineW;
      ctx.strokeStyle = nsLineColor;
      if (isBW && nsLamps.red) ctx.setLineDash([2.5 * scale, 2 * scale]);
      ctx.beginPath();
      ctx.moveTo(center - halfBox + 1.5, center - distFromCenterToStop);
      ctx.lineTo(center - 1.5, center - distFromCenterToStop);
      ctx.moveTo(center + 1.5, center + distFromCenterToStop);
      ctx.lineTo(center + halfBox - 1.5, center + distFromCenterToStop);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!isBW && isDark) {
        ctx.shadowColor = ewLineColor;
      }
      ctx.strokeStyle = ewLineColor;
      if (isBW && ewLamps.red) ctx.setLineDash([2.5 * scale, 2 * scale]);
      ctx.beginPath();
      ctx.moveTo(center - distFromCenterToStop, center + 1.5);
      ctx.lineTo(center - distFromCenterToStop, center + halfBox - 1.5);
      ctx.moveTo(center + distFromCenterToStop, center - halfBox + 1.5);
      ctx.lineTo(center + distFromCenterToStop, center - 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Subtle directional flow arrows inside lanes
      drawArrow(ctx, center - laneOffset, center - distFromCenterToStop - 14 * scale, 0, scale, isDark, isBW);
      drawArrow(ctx, center + laneOffset, center + distFromCenterToStop + 14 * scale, Math.PI, scale, isDark, isBW);
      drawArrow(ctx, center - distFromCenterToStop - 14 * scale, center + laneOffset, -Math.PI / 2, scale, isDark, isBW);
      drawArrow(ctx, center + distFromCenterToStop + 14 * scale, center - laneOffset, Math.PI / 2, scale, isDark, isBW);

      // 7. Traffic signal heads (4 corners with metallic bezel & optical glow)
      const headW = compactRef.current ? 11.5 : 14.5;
      const headH = compactRef.current ? 28 : 35;
      const headGap = compactRef.current ? 5 : 7;
      drawSignalHead(ctx, center - halfBox - headW - headGap, center - halfBox - headH - headGap, headW, headH, nsLamps, 'vertical', isBW);
      drawSignalHead(ctx, center + halfBox + headGap, center + halfBox + headGap, headW, headH, nsLamps, 'vertical', isBW);
      drawSignalHead(ctx, center + halfBox + headGap, center - halfBox - headW - headGap, headH, headW, ewLamps, 'horizontal', isBW);
      drawSignalHead(ctx, center - halfBox - headH - headGap, center + halfBox + headGap, headH, headW, ewLamps, 'horizontal', isBW);

      // 8. Vehicles from real TrafficEnvironment state
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.014);
      for (const v of env.vehicles) {
        const lenPx = v.length * scale;
        const widPx = Math.max(6, 2.85 * scale);
        const posPx = v.position * scale;

        let cx = center;
        let cy = center;
        let angle = 0;

        if (v.direction === 'N') {
          cx = center - laneOffset;
          cy = posPx - lenPx * 0.5;
          angle = Math.PI / 2;
        } else if (v.direction === 'S') {
          cx = center + laneOffset;
          cy = size - posPx + lenPx * 0.5;
          angle = -Math.PI / 2;
        } else if (v.direction === 'W') {
          cx = posPx - lenPx * 0.5;
          cy = center + laneOffset;
          angle = 0;
        } else {
          cx = size - posPx + lenPx * 0.5;
          cy = center - laneOffset;
          angle = Math.PI;
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);

        // Soft headlight beam cones in dark mode
        if (isDark && !isBW) {
          const beamLen = lenPx * 0.72;
          const beamGrad = ctx.createLinearGradient(lenPx * 0.45, 0, lenPx * 0.45 + beamLen, 0);
          beamGrad.addColorStop(0, 'rgba(254, 249, 195, 0.16)');
          beamGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(lenPx * 0.44, -widPx * 0.38);
          ctx.lineTo(lenPx * 0.45 + beamLen, -widPx * 0.78);
          ctx.lineTo(lenPx * 0.45 + beamLen, widPx * 0.78);
          ctx.lineTo(lenPx * 0.44, widPx * 0.38);
          ctx.closePath();
          ctx.fill();
        }

        // Emergency beacon halo
        if (v.isEmergency) {
          ctx.fillStyle = isBW
            ? `rgba(255, 255, 255, ${0.26 + pulse * 0.3})`
            : `rgba(239, 68, 68, ${0.2 + pulse * 0.24})`;
          roundRect(ctx, -lenPx * 0.68, -widPx * 0.94, lenPx * 1.36, widPx * 1.88, 5);
          ctx.fill();
        }

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        roundRect(ctx, -lenPx * 0.5 + 1, -widPx * 0.5 + 1.5, lenPx, widPx, 3);
        ctx.fill();

        // Car body
        ctx.fillStyle = isBW
          ? v.isEmergency
            ? '#FFFFFF'
            : '#E5E5E5'
          : v.isEmergency
            ? '#EF4444'
            : v.color;
        roundRect(ctx, -lenPx * 0.5, -widPx * 0.5, lenPx, widPx, 3);
        ctx.fill();

        if (isBW) {
          ctx.strokeStyle = v.isEmergency ? '#000000' : '#404040';
          ctx.lineWidth = v.isEmergency ? 1.5 : 0.8;
          ctx.stroke();
        } else {
          // Subtle top body bevel
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }

        // Cabin & windshield
        ctx.fillStyle = isBW
          ? v.isEmergency
            ? '#000000'
            : 'rgba(0,0,0,0.68)'
          : v.isEmergency
            ? '#FFFFFF'
            : 'rgba(7, 13, 22, 0.62)';
        roundRect(ctx, -lenPx * 0.2, -widPx * 0.36, lenPx * 0.44, widPx * 0.72, 1.8);
        ctx.fill();

        // Roof sheen highlight
        ctx.fillStyle = isBW ? 'rgba(255,255,255,0.2)' : 'rgba(255, 255, 255, 0.18)';
        roundRect(ctx, -lenPx * 0.14, -widPx * 0.26, lenPx * 0.22, widPx * 0.52, 1.2);
        ctx.fill();

        // Emergency flashing lightbar
        if (v.isEmergency) {
          ctx.fillStyle = isBW
            ? pulse > 0.5
              ? '#FFFFFF'
              : '#525252'
            : pulse > 0.5
              ? '#38BDF8'
              : '#FACC15';
          ctx.fillRect(-1.5, -widPx * 0.32, 3, widPx * 0.64);
        }

        // Headlights
        ctx.fillStyle = isBW ? '#FFFFFF' : 'rgba(254, 249, 195, 0.92)';
        ctx.fillRect(lenPx * 0.43, -widPx * 0.36, 1.7, widPx * 0.2);
        ctx.fillRect(lenPx * 0.43, widPx * 0.16, 1.7, widPx * 0.2);

        // Luminous brake lights when waiting
        if (v.status === 'waiting') {
          ctx.save();
          if (!isBW) {
            ctx.shadowBlur = 4;
            ctx.shadowColor = '#EF4444';
          }
          ctx.fillStyle = isBW ? '#000000' : '#F87171';
          ctx.fillRect(-lenPx * 0.5, -widPx * 0.36, 1.8, widPx * 0.24);
          ctx.fillRect(-lenPx * 0.5, widPx * 0.12, 1.8, widPx * 0.24);
          ctx.restore();
        }

        ctx.restore();
      }

      // 9. Center phase indicator with real elapsed timing progress ring
      const state = env.signal.state;
      const isGreen = state === 'NS_GREEN' || state === 'EW_GREEN';
      const isYellow = state.includes('YELLOW');
      const activeText =
        state === 'NS_GREEN' ? 'NS' : state === 'EW_GREEN' ? 'EW' : isYellow ? 'YLW' : 'RED';
      const phaseDuration = isGreen
        ? Math.max(1, env.scenario.timing.maxGreen)
        : isYellow
          ? Math.max(0.5, env.scenario.timing.yellowDuration)
          : Math.max(0.5, env.scenario.timing.allRedDuration);
      const progress = Math.min(1, Math.max(0, env.signal.timeInState / phaseDuration));
      const ringRadius = Math.max(11, halfBox * 0.46);
      const ringColor = isBW
        ? '#FFFFFF'
        : isGreen
          ? '#2DD4BF'
          : isYellow
            ? '#FACC15'
            : '#F87171';

      // Subtle inner dark medallion
      ctx.fillStyle = isBW ? 'rgba(0,0,0,0.75)' : 'rgba(7, 13, 22, 0.72)';
      ctx.beginPath();
      ctx.arc(center, center, ringRadius + 2, 0, Math.PI * 2);
      ctx.fill();

      // Track ring
      ctx.strokeStyle = isBW ? 'rgba(255,255,255,0.22)' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = compactRef.current ? 1.75 : 2.25;
      ctx.beginPath();
      ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Real elapsed time progress arc
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = compactRef.current ? 1.75 : 2.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(center, center, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();

      ctx.font = `700 ${compactRef.current ? 8.5 : 10.5}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ringColor;
      ctx.fillText(activeText, center, center + 0.5);

      // 10. Non-overlapping directional queue badges tucked beside approach aprons
      const q = env.getQueueLengths();
      const fontSize = compactRef.current ? 9.5 : 11;
      ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const th = compactRef.current ? 18 : 21;
      const badgeDefs: Array<{ dir: Direction; text: string; place: (tw: number) => [number, number] }> = [
        { dir: 'N', text: `N · Q:${q.N}`, place: (tw) => [center + halfBox + tw / 2 + 8, th / 2 + 8] },
        { dir: 'S', text: `S · Q:${q.S}`, place: (tw) => [center + halfBox + tw / 2 + 8, size - th / 2 - 8] },
        { dir: 'W', text: `W · Q:${q.W}`, place: (tw) => [tw / 2 + 8, center + halfBox + th / 2 + 7] },
        { dir: 'E', text: `E · Q:${q.E}`, place: (tw) => [size - tw / 2 - 8, center - halfBox - th / 2 - 7] },
      ];

      for (const b of badgeDefs) {
        const tw = ctx.measureText(b.text).width + 12;
        const [bx, by] = b.place(tw);
        const severe = q[b.dir] >= 7;
        const moderate = q[b.dir] >= 3;

        ctx.fillStyle = isBW
          ? severe
            ? '#000000'
            : '#FFFFFF'
          : isDark
            ? 'rgba(11, 19, 31, 0.9)'
            : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = isBW
          ? '#000000'
          : severe
            ? 'rgba(239, 68, 68, 0.72)'
            : moderate
              ? 'rgba(250, 204, 21, 0.65)'
              : isDark
                ? 'rgba(148, 163, 184, 0.24)'
                : 'rgba(100, 116, 139, 0.32)';
        ctx.lineWidth = isBW && moderate ? 1.8 : 1;
        roundRect(ctx, bx - tw / 2, by - th / 2, tw, th, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isBW
          ? severe
            ? '#FFFFFF'
            : '#000000'
          : severe
            ? isDark
              ? '#FCA5A5'
              : '#B91C1C'
            : moderate
              ? isDark
                ? '#FDE68A'
                : '#B45309'
              : isDark
                ? '#F1F5F9'
                : '#0F172A';
        ctx.fillText(b.text, bx, by + 0.5);
      }

      // 11. Optional top-left viewport label (clear of all road lanes and N badge)
      if (labelRef.current) {
        const lSize = compactRef.current ? 9.5 : 10.5;
        ctx.font = `600 ${lSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        const ltw = ctx.measureText(labelRef.current).width + 14;
        const lh = compactRef.current ? 18 : 21;
        ctx.fillStyle = isBW
          ? '#000000'
          : isDark
            ? 'rgba(11, 19, 31, 0.9)'
            : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = isBW
          ? '#000000'
          : isDark
            ? 'rgba(148, 163, 184, 0.2)'
            : 'rgba(100, 116, 139, 0.25)';
        ctx.lineWidth = 1;
        roundRect(ctx, 8, 8, ltw, lh, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isBW
          ? '#FFFFFF'
          : isDark
            ? '#E2E8F0'
            : '#0F172A';
        ctx.fillText(labelRef.current, 15, 8 + lh / 2 + 0.5);
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [envRef]);

  return (
    <div
      ref={containerRef}
      className={`w-full aspect-square flex items-center justify-center overflow-hidden rounded-xl border ${
        theme === 'bw'
          ? 'bg-white border-neutral-900'
          : 'bg-[#E5ECF2] dark:bg-[#060C14] border-slate-200 dark:border-white/[0.1]'
      } ${className}`}
    >
      <canvas
        ref={canvasRef}
        data-testid={testId}
        aria-label={label ? `${label} traffic intersection simulation` : 'Four-way traffic intersection simulation'}
        className="block max-w-full max-h-full"
      />
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSignalHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lamps: { red: boolean; yellow: boolean; green: boolean },
  orientation: 'vertical' | 'horizontal',
  isBW: boolean
) {
  ctx.fillStyle = isBW ? '#000000' : '#080E18';
  ctx.strokeStyle = isBW ? '#FFFFFF' : 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = isBW ? 1.2 : 1;
  roundRect(ctx, x, y, w, h, 4.5);
  ctx.fill();
  ctx.stroke();

  const colors: Array<{ on: boolean; onColor: string; offColor: string; letter: string }> = isBW
    ? [
        { on: lamps.red, onColor: '#FFFFFF', offColor: '#2E2E2E', letter: 'R' },
        { on: lamps.yellow, onColor: '#FFFFFF', offColor: '#2E2E2E', letter: 'Y' },
        { on: lamps.green, onColor: '#FFFFFF', offColor: '#2E2E2E', letter: 'G' },
      ]
    : [
        { on: lamps.red, onColor: '#F87171', offColor: '#2C1416', letter: 'R' },
        { on: lamps.yellow, onColor: '#FACC15', offColor: '#2C2611', letter: 'Y' },
        { on: lamps.green, onColor: '#34D399', offColor: '#0F2A20', letter: 'G' },
      ];

  const r = Math.min(w, h) * 0.27;
  colors.forEach((c, idx) => {
    const cx = orientation === 'vertical' ? x + w / 2 : x + (w / 4) * (idx + 1);
    const cy = orientation === 'vertical' ? y + (h / 4) * (idx + 1) : y + h / 2;

    if (c.on) {
      ctx.fillStyle = isBW ? 'rgba(255,255,255,0.28)' : `${c.onColor}42`;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = c.on ? c.onColor : c.offColor;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    if (isBW && c.on && r >= 2.6) {
      ctx.fillStyle = '#000000';
      ctx.font = `700 ${Math.max(5, Math.round(r * 1.55))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.letter, cx, cy + 0.4);
    }
  });
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  isDark: boolean,
  isBW: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = isBW
    ? 'rgba(255, 255, 255, 0.7)'
    : isDark
      ? 'rgba(148, 163, 184, 0.28)'
      : 'rgba(241, 245, 249, 0.5)';
  ctx.lineWidth = Math.max(1, 0.48 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -2.8 * scale);
  ctx.lineTo(0, 2.5 * scale);
  ctx.moveTo(-1.8 * scale, 0.6 * scale);
  ctx.lineTo(0, 2.6 * scale);
  ctx.lineTo(1.8 * scale, 0.6 * scale);
  ctx.stroke();
  ctx.restore();
}
