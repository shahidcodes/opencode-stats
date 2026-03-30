import { Database } from 'bun:sqlite';
import { StatsCache } from './cache.js';
import type { MessageData, DayStats, Period, ModelStats } from './types.js';
import { formatDateKey, getISOWeekStart } from './utils.js';
import { getSelectedDatabases, updateDatabaseLastUsed, type DbConfig } from './config.js';

export class StatsBuilder {
  private sourceDb: Database | null = null;
  private cache: StatsCache | null = null;
  private currentDbPath: string | null = null;
  private currentDbId: string | null = null;
  private error: string | null = null;

  constructor() {
    try {
      this.cache = StatsCache.create();
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Failed to initialize cache';
    }
  }

  getError(): string | null {
    return this.error;
  }

  private initSourceDb(dbPath: string): boolean {
    if (this.sourceDb && this.currentDbPath === dbPath) {
      return true;
    }
    
    this.closeSourceDb();
    
    try {
      this.sourceDb = new Database(dbPath);
      this.currentDbPath = dbPath;
      this.error = null;
      return true;
    } catch (err) {
      this.error = err instanceof Error ? err.message : `Failed to open database: ${dbPath}`;
      this.sourceDb = null;
      this.currentDbPath = null;
      return false;
    }
  }

  private closeSourceDb(): void {
    if (this.sourceDb) {
      this.sourceDb.close();
      this.sourceDb = null;
      this.currentDbPath = null;
    }
  }

  rebuildForDatabase(dbConfig: DbConfig, isCliMode = false): boolean {
    if (isCliMode) {
      console.log(`Building stats cache from: ${dbConfig.path} (${dbConfig.name})`);
    }
    
    if (!this.cache) {
      this.error = 'Cache not initialized';
      return false;
    }
    
    if (!this.initSourceDb(dbConfig.path)) {
      if (isCliMode) {
        console.error(`Failed to open database: ${dbConfig.path}`);
      }
      return false;
    }
    
    if (!this.sourceDb) {
      return false;
    }

    this.cache.clearForDatabase(dbConfig.id);

    try {
      interface SourceRow {
        data: string;
        time_created: number;
      }

      const rawRows = this.sourceDb.query(`
        SELECT data, time_created
        FROM message
        ORDER BY time_created ASC
      `).all();

      let processed = 0;

      for (const rawRow of rawRows) {
        if (!rawRow || typeof rawRow !== 'object') continue;
        const row = rawRow as SourceRow;
        if (typeof row.data !== 'string' || typeof row.time_created !== 'number') continue;

        try {
          const data: MessageData = JSON.parse(row.data);
          if (!data.tokens) continue;

          const timestamp = data.time.created || row.time_created;
          const date = new Date(timestamp);
          if (!date || isNaN(date.getTime())) {
            continue;
          }
          const dateKey = formatDateKey(date, 'day');
          const modelKey = data.modelID || 'unknown';

          const tokens = data.tokens;
          const input = Math.max(0, tokens.input || 0);
          const output = Math.max(0, tokens.output || 0);
          const cached = Math.max(0, (tokens.cache?.read || 0) + (tokens.cache?.write || 0));
          const reasoning = Math.max(0, tokens.reasoning || 0);
          const total = input + output + cached + reasoning;

          const stats: ModelStats = {
            input,
            output,
            cached,
            reasoning,
            total,
            count: 1
          };

          this.cache.saveStats(dateKey, modelKey, dbConfig.id, stats);
          processed++;
        } catch {
        }
      }

      this.cache.setLastProcessedTime(Date.now(), dbConfig.id);
      updateDatabaseLastUsed(dbConfig.id);
      if (isCliMode) {
        console.log(`Cache built for ${dbConfig.name}! Processed ${processed} messages.`);
      }
      return true;
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Failed to rebuild cache';
      if (isCliMode) {
        console.error('Rebuild error:', this.error);
      }
      return false;
    }
  }

  rebuildAll(clearExisting = false, isCliMode = false): boolean {
    if (!this.cache) {
      this.error = 'Cache not initialized';
      return false;
    }
    
    const databases = getSelectedDatabases();
    
    if (databases.length === 0) {
      if (isCliMode) {
        console.error('No databases selected for rebuild');
      }
      this.error = 'No databases selected for rebuild';
      return false;
    }

    if (clearExisting) {
      this.cache.clear();
    }

    let allSuccess = true;
    for (const db of databases) {
      const success = this.rebuildForDatabase(db, isCliMode);
      if (!success) allSuccess = false;
    }

    return allSuccess;
  }

  getStatsForPeriod(period: Period): DayStats[] {
    if (!this.cache) {
      return [];
    }
    
    const selectedDbs = getSelectedDatabases();
    const dbIds = selectedDbs.map(db => db.id);
    
    const allStats = this.cache.getAllStats(dbIds.length > 0 ? dbIds : undefined);

    if (period === 'lifetime') {
      return allStats;
    }

    // Filter based on period
    const now = new Date();
    let cutoffTime: number;

    switch (period) {
      case 'day':
        cutoffTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        break;
      case 'week':
        cutoffTime = getISOWeekStart(now).getTime();
        break;
      case 'month':
        cutoffTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        break;
      case 'year':
        cutoffTime = new Date(now.getFullYear(), 0, 1).getTime();
        break;
      default:
        cutoffTime = 0;
    }

    return allStats.filter(day => {
      const parts = day.date.split('-');
      if (parts.length !== 3) return false;
      const [year, month, dayNum] = parts.map(Number);
      if (isNaN(year) || isNaN(month) || isNaN(dayNum)) return false;
      const dayTime = new Date(year, month - 1, dayNum).getTime();
      if (isNaN(dayTime)) return false;
      return dayTime >= cutoffTime;
    });
  }

  getCachedDatabaseIds(): string[] {
    if (!this.cache) {
      return [];
    }
    try {
      return this.cache.getDatabaseIdsInCache();
    } catch {
      return [];
    }
  }

  close(): void {
    this.closeSourceDb();
    if (this.cache) {
      this.cache.close();
    }
  }
}
