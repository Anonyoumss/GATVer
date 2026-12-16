import { useEffect, useRef } from 'react';
import { animate } from 'animejs';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ProgressRing({
  percent,
  size = 84,
  strokeWidth = 7,
  label,
}: ProgressRingProps) {
  const circleRef = useRef<SVGCircleElement | null>(null);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));

  useEffect(() => {
    if (!circleRef.current) return;
    const targetOffset = circumference * (1 - clamped / 100);
    animate(circleRef.current, {
      strokeDashoffset: [circumference, targetOffset],
      duration: 650,
      ease: 'outQuad',
    });
  }, [clamped, circumference]);

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--md-sys-color-surface-container)"
          strokeWidth={strokeWidth}
        />
        <circle
          ref={circleRef}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--md-sys-color-primary)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
          strokeLinecap="round"
        />
      </svg>
      <span
        className="display-font"
        style={{
          position: 'absolute',
          fontSize: '0.95rem',
          fontWeight: 700,
        }}
      >
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
