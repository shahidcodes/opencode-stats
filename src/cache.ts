import { Database } from 'bun:sqlite';
import { join } from 'path';
import type { MessageData, DayStats, ModelStats } from './types.js';
import { getConfigDirPath } from './config.js';

const SCHEMA_VERSION = 3;

interface SchemaVersionRow {
  value: string;
}

interface StatsRow {
  date: string;
  model: string;
  input: number;
  output: number;
  cached: number;
  reasoning: number;
  total: number;
  count: number;
}

interface DbIdRow {
  db_id: string;
}

function validateStatsRow(row: unknown): StatsRow | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (
    typeof r.date !== 'string' ||
    typeof r.model !== 'string' ||
    typeof r.input !== 'number' ||
    typeof r.output !== 'number' ||
    typeof r.cached !== 'number' ||
    typeof r.reasoning !== 'number' ||
    typeof r.total !== 'number' ||
    typeof r.count !== 'number'
  ) {
    return null;
  }
  return {
    date: r.date,
    model: r.model,
    input: Math.max(0, r.input),
    output: Math.max(0, r.output),
    cached: Math.max(0, r.cached),
    reasoning: Math.max(0, r.reasoning),
    total: Math.max(0, r.total),
    count: Math.max(0, r.count),
  };
}

function getCachePath(): string {
  return join(getConfigDirPath(), 'kilo-stats-cache.db');
}

export class StatsCache {
  private db: Database | null = null;
  private error: string | null = null;

  private constructor() {}

  static create(): StatsCache {
    const cache = new StatsCache();
    try {
      cache.db = new Database(getCachePath());
      cache.checkAndMigrateSchema();
      cache.init();
    } catch (err) {
      cache.db = null;
      throw err instanceof Error ? err : new Error('Failed to open cache database');
    }
    return cache;
  }

  getError(): string | null {
    return this.error;
  }

  isReady(): boolean {
    return this.db !== null && this.error === null;
  }

  private checkAndMigrateSchema(): void {
    if (!this.db) return;
    
    try {
      const versionRow = this.db.query(
        "SELECT value FROM cache_metadata WHERE key = 'schema_version'"
      ).get() as SchemaVersionRow | undefined;
      
      const currentVersion = versionRow ? parseInt(versionRow.value, 10) : 0;
      
      if (isNaN(currentVersion)) {
        this.clear();
        return;
      }
      
      if (currentVersion < SCHEMA_VERSION) {
        console.log(`Cache schema outdated (${currentVersion} -> ${SCHEMA_VERSION}), clearing cache...`);
        this.db.exec('BEGIN TRANSACTION;');
        this.db.exec('DROP TABLE IF EXISTS stats_cache;');
        this.db.exec('DELETE FROM cache_metadata WHERE key = "schema_version";');
        this.db.exec('COMMIT;');
      }
    } catch {
      // If query fails, tables might not exist yet - that's fine
    }
  }

  private init(): void {
    if (!this.db) return;
    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS stats_cache (
          date TEXT NOT NULL,
          model TEXT NOT NULL,
          db_id TEXT NOT NULL,
          input INTEGER DEFAULT 0,
          output INTEGER DEFAULT 0,
          cached INTEGER DEFAULT 0,
          reasoning INTEGER DEFAULT 0,
          total INTEGER DEFAULT 0,
          count INTEGER DEFAULT 0,
          PRIMARY KEY (date, model, db_id)
        );

        CREATE TABLE IF NOT EXISTS cache_metadata (
          key TEXT PRIMARY KEY,
          value TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_stats_date ON stats_cache(date);
        CREATE INDEX IF NOT EXISTS idx_stats_model ON stats_cache(model);
        CREATE INDEX IF NOT EXISTS idx_stats_db ON stats_cache(db_id);
        CREATE INDEX IF NOT EXISTS idx_stats_db_date ON stats_cache(db_id, date);
      `);
      
      this.db.query(
        "INSERT OR REPLACE INTO cache_metadata (key, value) VALUES ('schema_version', ?)"
      ).run(SCHEMA_VERSION.toString());
    } catch (err) {
      throw new Error(`Failed to initialize cache tables: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  clear(): void {
    if (!this.db) return;
    try {
      this.db.exec('DELETE FROM stats_cache; DELETE FROM cache_metadata;');
    } catch (err) {
      throw new Error(`Failed to clear cache: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  clearForDatabase(dbId: string): void {
    if (!this.db) return;
    try {
      this.db.query('DELETE FROM stats_cache WHERE db_id = ?').run(dbId);
    } catch (err) {
      throw new Error(`Failed to clear cache for database ${dbId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  getLastProcessedTime(dbId?: string): number {
    if (!this.db) return 0;
    const key = dbId ? `last_processed_${dbId}` : 'last_processed';
    const row = this.db.query("SELECT value FROM cache_metadata WHERE key = ?").get(key) as SchemaVersionRow | undefined;
    if (!row || typeof row.value !== 'string') return 0;
    const parsed = parseInt(row.value, 10);
    return isNaN(parsed) ? 0 : parsed;
  }

  setLastProcessedTime(time: number, dbId?: string): void {
    if (!this.db) return;
    try {
      const key = dbId ? `last_processed_${dbId}` : 'last_processed';
      this.db.query("INSERT OR REPLACE INTO cache_metadata (key, value) VALUES (?, ?)").run(key, time.toString());
    } catch (err) {
      throw new Error(`Failed to set last processed time: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  saveStats(date: string, model: string, dbId: string, stats: ModelStats): void {
    if (!this.db) return;
    try {
      this.db.query(`
        INSERT INTO stats_cache (date, model, db_id, input, output, cached, reasoning, total, count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date, model, db_id) DO UPDATE SET
          input = input + excluded.input,
          output = output + excluded.output,
          cached = cached + excluded.cached,
          reasoning = reasoning + excluded.reasoning,
          total = total + excluded.total,
          count = count + excluded.count
      `).run(date, model, dbId, stats.input, stats.output, stats.cached, stats.reasoning, stats.total, stats.count);
    } catch (err) {
      throw new Error(`Failed to save stats for ${model} on ${date}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  getAllStats(dbIds?: string[]): DayStats[] {
    if (!this.db) return [];
    
    try {
      let query = `
        SELECT date, model, input, output, cached, reasoning, total, count
        FROM stats_cache
      `;
      
      if (dbIds && dbIds.length > 0) {
        const placeholders = dbIds.map(() => '?').join(',');
        query += ` WHERE db_id IN (${placeholders})`;
      }
      
      query += ' ORDER BY date ASC';
      
      const rawRows = this.db.query(query).all(...(dbIds || []));

      const dayMap = new Map<string, DayStats>();

      for (const rawRow of rawRows) {
        const row = validateStatsRow(rawRow);
        if (!row) continue;

        if (!dayMap.has(row.date)) {
          dayMap.set(row.date, {
            date: row.date,
            models: new Map(),
            total: { input: 0, output: 0, cached: 0, reasoning: 0, total: 0, count: 0 }
          });
        }

        const dayStats = dayMap.get(row.date)!;
        
        const existing = dayStats.models.get(row.model);
        if (existing) {
          existing.input += row.input;
          existing.output += row.output;
          existing.cached += row.cached;
          existing.reasoning += row.reasoning;
          existing.total += row.total;
          existing.count += row.count;
        } else {
          dayStats.models.set(row.model, {
            input: row.input,
            output: row.output,
            cached: row.cached,
            reasoning: row.reasoning,
            total: row.total,
            count: row.count
          });
        }

        dayStats.total.input += row.input;
        dayStats.total.output += row.output;
        dayStats.total.cached += row.cached;
        dayStats.total.reasoning += row.reasoning;
        dayStats.total.total += row.total;
        dayStats.total.count += row.count;
      }

      return Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    } catch (err) {
      throw new Error(`Failed to get all stats: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  getDatabaseIdsInCache(): string[] {
    if (!this.db) return [];
    try {
      const rawRows = this.db.query('SELECT DISTINCT db_id FROM stats_cache').all();
      return rawRows
        .map(r => {
          if (!r || typeof r !== 'object') return null;
          const rec = r as Record<string, unknown>;
          return typeof rec.db_id === 'string' ? rec.db_id : null;
        })
        .filter((id): id is string => id !== null);
    } catch (err) {
      throw new Error(`Failed to get database IDs from cache: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
