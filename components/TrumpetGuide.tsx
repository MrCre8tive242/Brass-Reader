'use client';
import { useEffect, useRef, useState } from 'react';
import { paintTrumpet, trumpetArt, trumpetCue, trumpetLine } from '@/lib/trumpetGuide';

export default function TrumpetGuide({ notes, getQ }: { notes: Parameters<typeof trumpetLine>[0]; getQ: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const at = trumpetLine(notes);
    let disposed = false, frame = 0;
    let last: number | null | undefined;
    trumpetArt().then(images => {
      if (disposed) return;
      const update = () => {
        const midi = at(getQ());
        if (last !== midi) {
          last = midi;
          paintTrumpet(ctx,images,midi,0,0,el.width,el.height);
          const cue = trumpetCue(midi);
          el.setAttribute('aria-label', midi === null ? 'Rest' : cue.name + ' · ' + cue.label);
        }
        frame = requestAnimationFrame(update);
      };
      update();
    }).catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; cancelAnimationFrame(frame); };
  }, [notes,getQ]);
  return failed ? <p role="alert">Could not load the trumpet. Reload to try again.</p> :
    <canvas ref={ref} role="img" data-testid="trumpet-guide" width={1750} height={580}
      style={{ display:'block', width:'100%', maxWidth:'min(960px, 80dvh)', height:'auto', margin:'8px auto', borderRadius:14 }} />;
}
