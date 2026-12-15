'use client';
import { useEffect, useRef, useState } from 'react';
import { hornArt, hornCue, hornLine, hornWord, paintHorn, type HornGuideId } from '@/lib/hornGuide';

export default function HornGuide({ instrument, notes, getQ }: { instrument: HornGuideId; notes: Parameters<typeof hornLine>[0]; getQ: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const at = hornLine(notes);
    let disposed = false, frame = 0;
    let last: number | null | undefined;
    setFailed(false);
    hornArt(instrument).then(art => {
      if (disposed) return;
      const update = () => {
        const midi = at(getQ());
        if (last !== midi) {
          last = midi;
          paintHorn(ctx,instrument,art,midi,0,0,el.width,el.height);
          const cue = hornCue(instrument,midi);
          el.setAttribute('aria-label', midi === null ? 'Rest' : cue.name + ' · ' + cue.label);
        }
        frame = requestAnimationFrame(update);
      };
      update();
    }).catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; cancelAnimationFrame(frame); };
  }, [instrument,notes,getQ]);
  return failed ? <p role="alert">Could not load the {hornWord(instrument).toLowerCase()} guide. Reload to try again.</p> :
    <canvas ref={ref} role="img" data-testid="horn-guide" data-instrument={instrument} width={1750} height={580}
      style={{ display:'block', width:'100%', maxWidth:'min(960px, 80dvh)', height:'auto', margin:'8px auto', borderRadius:14 }} />;
}
