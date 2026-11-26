// Penyimpanan SQLite lokal (node:sqlite bawaan Node 24). Satu baris JSON per meja.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { TableState } from '../shared/table';

export interface Stored { t: TableState; version: number; heartbeat: number }

export class Store {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS tables (
        id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, state TEXT NOT NULL,
        version INTEGER NOT NULL, updated_at INTEGER NOT NULL, heartbeat INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS devices (
        token_hash TEXT PRIMARY KEY, device_id TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT, table_id TEXT NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL);
    `);
  }

  loadAll(): Stored[] {
    const rows = this.db.prepare('SELECT state, version, heartbeat FROM tables').all() as { state: string; version: number; heartbeat: number }[];
    return rows.map((r) => ({ t: JSON.parse(r.state) as TableState, version: r.version, heartbeat: r.heartbeat }));
  }

  /** Simpan keadaan + laporan publik dalam satu transaksi. Gagal bila versi sudah berubah. */
  save(t: TableState, prevVersion: number, version: number, now: number, reports: string[]) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (prevVersion === 0) {
        this.db.prepare('INSERT INTO tables (id, code, state, version, updated_at, heartbeat) VALUES (?, ?, ?, ?, ?, ?)')
          .run(t.id, t.code, JSON.stringify(t), version, now, now);
      } else {
        const r = this.db.prepare('UPDATE tables SET state = ?, version = ?, updated_at = ?, heartbeat = ? WHERE id = ? AND version = ?')
          .run(JSON.stringify(t), version, now, now, t.id, prevVersion);
        if (r.changes !== 1) throw new Error('version conflict');
      }
      const ins = this.db.prepare('INSERT INTO reports (table_id, at, text) VALUES (?, ?, ?)');
      for (const text of reports) ins.run(t.id, now, text);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  heartbeat(ids: string[], now: number) {
    const st = this.db.prepare('UPDATE tables SET heartbeat = ? WHERE id = ?');
    for (const id of ids) st.run(now, id);
  }

  deviceFor(tokenHash: string): string | null {
    const r = this.db.prepare('SELECT device_id FROM devices WHERE token_hash = ?').get(tokenHash) as { device_id: string } | undefined;
    return r?.device_id ?? null;
  }

  addDevice(tokenHash: string, deviceId: string, now: number) {
    this.db.prepare('INSERT OR IGNORE INTO devices (token_hash, device_id, created_at) VALUES (?, ?, ?)').run(tokenHash, deviceId, now);
  }

  close() { this.db.close(); }
}
