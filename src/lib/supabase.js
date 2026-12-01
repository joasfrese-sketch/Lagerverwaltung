import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY fehlen (siehe .env.example)');

export const supabase = createClient(url, key);

// Echtzeit-Kanal mit festem Namen: ein bereits vorhandener gleichnamiger Kanal wird zuerst entfernt
// (sonst „cannot add postgres_changes callbacks … after subscribe()“, wenn eine Seite zweimal aufgebaut wird)
export function freshChannel(name) {
  for (const c of supabase.getChannels()) if (c.topic === `realtime:${name}`) supabase.removeChannel(c);
  return supabase.channel(name);
}

// Einheitliche Fehlerbehandlung für Supabase-Antworten
export function unwrap({ data, error }) {
  if (error) throw new Error(error.message || 'Unbekannter Fehler');
  return data;
}

// Liefert bei Fehlern (z. B. Tabelle noch nicht migriert) einen Ersatzwert statt abzubrechen
export async function safeData(query, fallback = []) {
  const { data, error } = await query;
  return error ? fallback : data;
}
