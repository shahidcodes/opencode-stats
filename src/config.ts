import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, unlinkSync } from 'fs';
import { join } from 'path';
import { homedir, platform } from 'os';

export interface DbConfig {
  id: string;
  name: string;
  path: string;
  lastUsed?: number;
}

export interface AppConfig {
  databases: DbConfig[];
  activeDbId: string | null;
  selectedDbIds: string[]; // Multiple DBs can be selected for aggregation
  version: number;
}

const CONFIG_VERSION = 1;

function getConfigDir(): string {
  const os = platform();
  
  switch (os) {
    case 'darwin':
      // macOS: ~/Library/Application Support/kilo-stats/
      return join(homedir(), 'Library', 'Application Support', 'kilo-stats');
    case 'win32':
      // Windows: %APPDATA%/kilo-stats/
      return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'kilo-stats');
    case 'linux':
    default:
      // Linux: ~/.config/kilo-stats/
      return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'kilo-stats');
  }
}

function getConfigPath(): string {
  return join(getConfigDir(), 'config.json');
}

function ensureConfigDir(): void {
  const configDir = getConfigDir();
  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true });
  }
}

export function loadConfig(): AppConfig {
  ensureConfigDir();
  const configPath = getConfigPath();
  
  if (!existsSync(configPath)) {
    return {
      databases: [],
      activeDbId: null,
      selectedDbIds: [],
      version: CONFIG_VERSION,
    };
  }
  
  try {
    const data = readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(data);
    const config: AppConfig = {
      databases: Array.isArray(parsed.databases) ? parsed.databases : [],
      activeDbId: typeof parsed.activeDbId === 'string' ? parsed.activeDbId : null,
      selectedDbIds: Array.isArray(parsed.selectedDbIds) ? parsed.selectedDbIds : [],
      version: typeof parsed.version === 'number' ? parsed.version : CONFIG_VERSION,
    };
    return config;
  } catch {
    return {
      databases: [],
      activeDbId: null,
      selectedDbIds: [],
      version: CONFIG_VERSION,
    };
  }
}

export function saveConfig(config: AppConfig): void {
  ensureConfigDir();
  const configPath = getConfigPath();
  const tmpPath = `${configPath}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(config, null, 2), 'utf-8');
  renameSync(tmpPath, configPath);
}

export function addDatabase(name: string, path: string): DbConfig {
  if (!existsSync(path)) {
    throw new Error(`Database path does not exist: ${path}`);
  }
  
  const config = loadConfig();
  const id = `db_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  
  const db: DbConfig = {
    id,
    name,
    path,
    lastUsed: Date.now(),
  };
  
  config.databases.push(db);
  
  if (!config.activeDbId) {
    config.activeDbId = id;
  }
  
  saveConfig(config);
  return db;
}

export function removeDatabase(id: string): void {
  const config = loadConfig();
  config.databases = config.databases.filter(db => db.id !== id);
  
  if (config.activeDbId === id) {
    config.activeDbId = config.databases[0]?.id || null;
  }
  
  saveConfig(config);
}

export function setActiveDatabase(id: string): void {
  const config = loadConfig();
  const db = config.databases.find(d => d.id === id);
  
  if (db) {
    config.activeDbId = id;
    db.lastUsed = Date.now();
    saveConfig(config);
  }
}

export function getActiveDatabase(): DbConfig | null {
  const config = loadConfig();
  
  if (!config.activeDbId) {
    return config.databases[0] || null;
  }
  
  return config.databases.find(db => db.id === config.activeDbId) || config.databases[0] || null;
}

export function updateDatabaseLastUsed(id: string): void {
  const config = loadConfig();
  const db = config.databases.find(d => d.id === id);
  
  if (db) {
    db.lastUsed = Date.now();
    saveConfig(config);
  }
}

export function getSelectedDatabases(): DbConfig[] {
  const config = loadConfig();
  if (config.selectedDbIds.length === 0) {
    // Fallback to active DB or first available
    const active = getActiveDatabase();
    return active ? [active] : [];
  }
  return config.databases.filter(db => config.selectedDbIds.includes(db.id));
}

export function setSelectedDatabases(ids: string[]): void {
  const config = loadConfig();
  // Only allow valid database IDs
  config.selectedDbIds = ids.filter(id => config.databases.some(db => db.id === id));
  saveConfig(config);
}

export function toggleDatabaseSelection(id: string): boolean {
  const config = loadConfig();
  const idx = config.selectedDbIds.indexOf(id);
  
  if (idx >= 0) {
    config.selectedDbIds.splice(idx, 1);
  } else {
    config.selectedDbIds.push(id);
  }
  
  saveConfig(config);
  return idx < 0; // Returns true if now selected
}

export function isDatabaseSelected(id: string): boolean {
  const config = loadConfig();
  return config.selectedDbIds.includes(id);
}

export function listDatabases(): DbConfig[] {
  const config = loadConfig();
  return config.databases;
}

export function getConfigDirPath(): string {
  return getConfigDir();
}
