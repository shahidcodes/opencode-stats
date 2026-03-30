# Kilo Stats

A TUI (Terminal User Interface) for viewing Kilo CLI token usage statistics.

## Features

- **Day-wise token usage** per model with aggregated totals
- **Multiple time periods**: day, week, month, year, lifetime
- **Two views**: Model Summary and Day-wise Breakdown
- **Interactive navigation** with keyboard controls
- **Human-readable numbers**: Toggle between full (12,345,678) and compact (12.35M, 1.2k) formats
- **Multi-database support**: Manage multiple CLI databases (Kilo, Opencode-based CLIs, etc.)
- **Performance optimized** with preprocessing cache

## Installation

```bash
bun install
bun run build
```

Or use the install script:

```bash
./install.sh
```

## Usage

### First Time Setup

Build the stats cache from your database:

```bash
./dist/kilo-stats --rebuild --exit
```

### Run the TUI

```bash
./dist/kilo-stats
```

### Commands

| Command | Description |
|---------|-------------|
| `--help` / `-h` | Show help |
| `--rebuild` / `-r` | Rebuild stats cache from active database |
| `--rebuild --exit` | Rebuild cache and exit (no TUI) |

## Keyboard Controls

| Key | Action |
|-----|--------|
| `←` / `→` or `h` / `l` | Change period (day/week/month/year/lifetime) |
| `Tab` or `t` | Switch between Summary and Day-wise views |
| `↑` / `↓` or `j` / `k` | Navigate rows |
| `m` | Open **Database Manager** |
| `n` | Toggle number format (full / human-readable like 1.2k, 100k, 1.51M) |
| `r` | Refresh data |
| `q` or `Esc` | Quit |

### Database Manager Controls

Press `m` in the main TUI to open the database manager:

| Key | Action |
|-----|--------|
| `a` | Add new database |
| `d` | Delete selected database |
| `s` | Switch to selected database |
| `↑` / `↓` or `j` / `k` | Select database |
| `?` | Toggle help |
| `q` or `Esc` | Back to main view |

## Multi-Database Support

Kilo Stats supports multiple databases, making it compatible with:
- Kilo CLI
- Opencode-based CLIs
- Any CLI using similar database structure

### Adding a Database

1. Press `m` in the main TUI
2. Press `a` to add
3. Enter a name (e.g., "MyOpencode")
4. Enter the full path (e.g., `/Users/name/.local/share/opencode/data/opencode.db`)

### Database Config Location

Database paths are stored in an OS-specific config directory:

| OS | Config Directory |
|----|------------------|
| macOS | `~/Library/Application Support/kilo-stats/` |
| Linux | `~/.config/kilo-stats/` |
| Windows | `%APPDATA%\kilo-stats\` |

The config file is `config.json` in that directory.

## Number Format Toggle

Press `n` to toggle between:
- **Full format**: `12,345,678`
- **Human-readable**: 
  - `456` (under 1K)
  - `12.5k` (1K - 999K, 1 decimal)
  - `1.51M` (1M+, 2 decimals)

## How It Works

1. The `--rebuild` command reads your source database and creates a pre-processed cache (`kilo-stats-cache.db`)
2. The TUI reads from this cache for fast, responsive performance
3. Cache includes daily aggregations per model with input/output/cached/total token counts
4. Multiple source databases can be configured and switched between

## Project Structure

```
src/
  cli.tsx         # Entry point with argument parsing
  app.tsx         # Main TUI component (Ink)
  db-manager.tsx  # Database management UI
  builder.ts      # Stats extraction and caching logic
  cache.ts        # Cache database operations
  config.ts       # OS-based config management
  types.ts        # TypeScript type definitions
  utils.ts        # Utility functions
```

## Development

```bash
# Run in development mode with hot reload
bun run dev

# Run with rebuild
bun run src/cli.tsx --rebuild

# Build binary
bun run build
```

## Requirements

- [Bun](https://bun.sh/) runtime
- Source database with message table containing token data
