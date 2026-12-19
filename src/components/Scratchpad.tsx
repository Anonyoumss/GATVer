import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MaterialIcon } from './common/MaterialIcon';

interface Props {
  open: boolean;
  onClose: () => void;
}

const COLORS = ['#7c4dff', '#00b8d4', '#e53935', '#43a047', '#f9a825', 'var(--md-sys-color-on-surface)'];

export default function Scratchpad({ open, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(3);
  const [erase, setErase] = useState(false);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  }, [open]);

  if (!open) return null;

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: React.PointerEvent) => {
    drawing.current = true;
    last.current = pos(e);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const p = pos(e);
    ctx.strokeStyle = erase
      ? getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-surface-container-highest').trim() || '#eee'
      : color;
    ctx.lineWidth = erase ? 24 : size;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const up = () => {
    drawing.current = false;
    last.current = null;
  };

  const clear = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 90,
        background: 'var(--md-sys-color-scrim)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.92, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(720px, 96vw)', height: 'min(560px, 86vh)',
          background: 'var(--md-sys-color-surface)',
          borderRadius: 20,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          boxShadow: 'var(--md-sys-elevation-3)',
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
          borderBottom: '1px solid var(--md-sys-color-outline-variant)',
        }}>
          <MaterialIcon name="edit_note" size={20} />
          <strong style={{ flex: 1 }}>Scratchpad</strong>
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => { setColor(c); setErase(false); }}
              aria-label={`Color ${c}`}
              style={{
                width: 26, height: 26, borderRadius: '50%', border: 'none',
                background: c.startsWith('var') ? 'var(--md-sys-color-on-surface)' : c,
                cursor: 'pointer',
                outline: !erase && color === c ? '2px solid var(--md-sys-color-primary)' : 'none',
                outlineOffset: 2, flexShrink: 0,
              }}
            />
          ))}
          <input
            type="range" min={1} max={10} value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            aria-label="Brush size"
            style={{ width: 80 }}
          />
          <button
            className={`btn ${erase ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '6px 10px', fontSize: '0.8rem' }}
            onClick={() => setErase((v) => !v)}
          >
            <MaterialIcon name="ink_eraser" size={16} /> Erase
          </button>
          <button className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={clear}>
            <MaterialIcon name="delete" size={16} /> Clear
          </button>
          <button className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={onClose} aria-label="Close scratchpad">
            <MaterialIcon name="close" size={18} />
          </button>
        </div>
        <canvas
          ref={canvasRef}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={up}
          style={{
            flex: 1, width: '100%', touchAction: 'none',
            background: 'var(--md-sys-color-surface-container-low)',
            cursor: 'crosshair',
          }}
        />
      </motion.div>
    </motion.div>
  );
}
