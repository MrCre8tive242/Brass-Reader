'use client';

import { useEffect, useState } from 'react';

export const appearances = ['System', 'Light', 'Dark', 'Outdoor'] as const;

export default function Appearance({ control = false }: { control?: boolean }) {
  const [value, setValue] = useState('System');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('brass-reader:display');
      if (appearances.some(a => a === saved) && saved) {
        document.documentElement.dataset.display = saved;
        setValue(saved);
      }
    } catch { /* browser storage may be disabled */ }
  }, []);
  return control ? <label className="display-picker">Display
    <select aria-label="Display theme" value={value} onChange={e => {
      const selected = e.target.value;
      setValue(selected);
      document.documentElement.dataset.display = selected;
      try { localStorage.setItem('brass-reader:display',selected); } catch { /* session only */ }
    }}>{appearances.map(a=><option key={a}>{a}</option>)}</select>
  </label> : null;
}
