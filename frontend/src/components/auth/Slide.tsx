import { useState } from 'react';
import type { ReactNode } from 'react';

/** Opens and closes smoothly, and keeps its last content on show while it closes. */
export default function Slide({ id, children }: { id: string; children: ReactNode }) {
  const open = Boolean(id);
  const [last, setLast] = useState<{ id: string; children: ReactNode }>({ id, children });
  if (open && last.id !== id) setLast({ id, children });

  return (
    <div className={`ab-slide ${open ? 'ab-slide-open' : ''}`} inert={!open} aria-hidden={!open}>
      <div className="min-h-0 overflow-hidden">
        <div key={last.id} className="ab-rise">{open ? children : last.children}</div>
      </div>
    </div>
  );
}
