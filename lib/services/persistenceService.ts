// NEXORA POS - AppState persistence (survives reload via Dexie)
import { db } from '../db';

export async function loadAppState<T>(id: string): Promise<T | undefined> {
  try {
    const rec = await db.appState.get(id);
    return rec ? (rec.value as T) : undefined;
  } catch (err) {
    console.error(`[Persistence] load ${id} failed:`, err);
    return undefined;
  }
}

export async function saveAppState(id: string, value: unknown): Promise<void> {
  try {
    await db.appState.put({ id, value, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error(`[Persistence] save ${id} failed:`, err);
  }
}
