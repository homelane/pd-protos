import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../app';
import { api } from '../lib/api';

/** Starts an empty preset and opens it in the preset builder. */
export function NewPresetButton({ className }: { className?: string }) {
  const nav = useNavigate();
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <button className={className} disabled={busy} title="Put live SKUs together as one unit: a TV unit with its wall panel, a wardrobe with a study table, a tall unit with its oven"
      onClick={async () => {
        const name = prompt('Name the preset, e.g. "TV wall: two TV units with a Linea panel"');
        if (!name?.trim()) return;
        setBusy(true);
        try { const b = await api.createPreset({ name: name.trim(), parts: [] }); nav(`/sku/${b.sku.id}`); }
        catch (e) { notify((e as Error).message, 'error'); }
        setBusy(false);
      }}>{busy ? 'Starting' : 'Put together a preset'}</button>
  );
}
