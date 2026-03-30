#!/usr/bin/env bun
import React from 'react';
import { render } from 'ink';
import { StatsBuilder } from './builder.js';
import App from './app.js';
import { getConfigDirPath } from './config.js';

const args = process.argv.slice(2);
const shouldRebuild = args.includes('--rebuild') || args.includes('-r');
const showHelp = args.includes('--help') || args.includes('-h');

if (showHelp) {
  console.log('');
  console.log('Kilo Stats - Token Usage TUI');
  console.log('');
  console.log('Usage:');
  console.log('  kilo-stats                    Start TUI with cached data');
  console.log('  kilo-stats --rebuild          Rebuild cache from current DB');
  console.log('  kilo-stats --rebuild --exit   Rebuild cache and exit (no TUI)');
  console.log('  kilo-stats --help             Show this help');
  console.log('');
  console.log('In TUI:');
  console.log('  ←/→ or h/l    Change period');
  console.log('  ↑/↓ or j/k    Navigate rows');
  console.log('  1-5           Quick period selection');
  console.log('  m             Manage databases');
  console.log('  n             Toggle number format (full/1.2k)');
  console.log('  r             Refresh data');
  console.log('  q or Esc      Quit');
  console.log('');
  console.log('Config directory:');
  console.log('  ' + getConfigDirPath());
  console.log('');
  process.exit(0);
}

if (shouldRebuild) {
  console.log('Rebuilding stats cache for selected databases...');
  const builder = new StatsBuilder();
  const success = builder.rebuildAll(true, true);
  builder.close();
  
  if (success) {
    console.log('Cache built successfully!');
  } else {
    console.error('Failed to build cache:', builder.getError() || 'Unknown error');
    process.exit(1);
  }
  
  if (args.includes('--exit')) {
    process.exit(success ? 0 : 1);
  }
}

if (!process.stdin.isTTY && !args.includes('--force')) {
  console.log('');
  console.log('TUI requires an interactive terminal.');
  console.log('');
  console.log('Usage:');
  console.log('  kilo-stats                    # Start TUI with cached data');
  console.log('  kilo-stats --rebuild          # Rebuild cache and start TUI');
  console.log('  kilo-stats --rebuild --exit    # Rebuild cache and exit');
  console.log('  kilo-stats --help             # Show detailed help');
  console.log('');
  console.log('Config: ' + getConfigDirPath());
  console.log('');
  process.exit(0);
}

let builder: StatsBuilder | null = null;
let appInstance: ReturnType<typeof render> | null = null;

const cleanup = () => {
  if (builder) {
    builder.close();
    builder = null;
  }
  if (appInstance) {
    appInstance.unmount();
    appInstance = null;
  }
};

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});

process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

try {
  builder = new StatsBuilder();
  appInstance = render(<App />);
} catch (err) {
  cleanup();
  console.error('Failed to start:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
}
