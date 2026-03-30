import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import { Box, Text, useInput, useApp, useStdout } from 'ink';
import { StatsBuilder } from './builder.js';
import type { Period, DayStats, ModelStats } from './types.js';
import { formatTokens, formatHumanReadable } from './utils.js';
import DatabaseManager from './db-manager.js';
import { getSelectedDatabases, setSelectedDatabases, listDatabases, type DbConfig } from './config.js';
import { COLORS, UI_CONSTANTS } from './colors.js';

const PERIODS: Period[] = ['day', 'week', 'month', 'year', 'lifetime'];

function padLeft(str: string, width: number): string {
  const len = str.length;
  if (len >= width) return str;
  return ' '.repeat(width - len) + str;
}

function calculateColumnWidths(terminalWidth: number): { model: number; input: number; output: number; cached: number; reasoning: number; total: number } {
  const availableWidth = Math.max(UI_CONSTANTS.MIN_TERMINAL_WIDTH, terminalWidth - UI_CONSTANTS.TERMINAL_PADDING);
  const minColWidths = UI_CONSTANTS.MIN_COLUMN_WIDTHS;
  const totalMinWidth = minColWidths.model + minColWidths.input + minColWidths.output + minColWidths.cached + minColWidths.reasoning + minColWidths.total;
  
  if (availableWidth <= totalMinWidth) {
    return minColWidths;
  }
  
  const extraWidth = availableWidth - totalMinWidth;
  const modelShare = Math.floor(extraWidth * UI_CONSTANTS.COLUMN_MODEL_SHARE);
  const tokenShare = Math.floor(extraWidth * UI_CONSTANTS.COLUMN_TOKEN_SHARE / 5);
  
  return {
    model: minColWidths.model + modelShare,
    input: minColWidths.input + tokenShare,
    output: minColWidths.output + tokenShare,
    cached: minColWidths.cached + tokenShare,
    reasoning: minColWidths.reasoning + tokenShare,
    total: minColWidths.total + tokenShare,
  };
}

function aggregateStats(data: DayStats[]): { models: Map<string, ModelStats>; total: ModelStats; sessionCount: number } {
  const models = new Map<string, ModelStats>();
  const total = { input: 0, output: 0, cached: 0, reasoning: 0, total: 0, count: 0 };
  let sessionCount = 0;

  for (const day of data) {
    sessionCount += day.total.count > 0 ? 1 : 0;
    
    for (const [model, stats] of day.models) {
      if (!models.has(model)) {
        models.set(model, { input: 0, output: 0, cached: 0, reasoning: 0, total: 0, count: 0 });
      }
      const m = models.get(model)!;
      m.input += stats.input;
      m.output += stats.output;
      m.cached += stats.cached;
      m.reasoning += stats.reasoning;
      m.total += stats.total;
      m.count += stats.count;
    }
    total.input += day.total.input;
    total.output += day.total.output;
    total.cached += day.total.cached;
    total.reasoning += day.total.reasoning;
    total.total += day.total.total;
    total.count += day.total.count;
  }

  return { models, total, sessionCount };
}

type BackgroundColor = 'black' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white' | 'gray' | 'grey';

interface ModelRowProps {
  model: string;
  stats: ModelStats;
  isSelected: boolean;
  humanReadable: boolean;
  colWidths: { model: number; input: number; output: number; cached: number; reasoning: number; total: number };
}

function ModelRow({ model, stats, isSelected, humanReadable, colWidths }: ModelRowProps) {
  const modelDisplay = model.length > colWidths.model - 4 ? model.slice(0, colWidths.model - 4) + '..' : model;
  const bg: { backgroundColor?: BackgroundColor } = isSelected && COLORS.bgSelected 
    ? { backgroundColor: COLORS.bgSelected as BackgroundColor } 
    : {};

  const fmt = (n: number) => humanReadable ? formatHumanReadable(n) : formatTokens(n);

  return (
    <Box {...bg}>
      <Box width={colWidths.model}>
        <Text color={isSelected ? COLORS.selected : COLORS.model}>{isSelected ? '▸ ' : '  '}{modelDisplay}</Text>
      </Box>
      <Box width={colWidths.input} justifyContent="flex-end">
        <Text color={isSelected ? COLORS.selected : COLORS.input}>{padLeft(fmt(stats.input), colWidths.input - 2)}</Text>
      </Box>
      <Box width={colWidths.output} justifyContent="flex-end">
        <Text color={isSelected ? COLORS.selected : COLORS.output}>{padLeft(fmt(stats.output), colWidths.output - 2)}</Text>
      </Box>
      <Box width={colWidths.cached} justifyContent="flex-end">
        <Text color={isSelected ? COLORS.selected : COLORS.cached}>{padLeft(fmt(stats.cached), colWidths.cached - 2)}</Text>
      </Box>
      <Box width={colWidths.reasoning} justifyContent="flex-end">
        <Text color={isSelected ? COLORS.selected : COLORS.total}>{padLeft(fmt(stats.reasoning), colWidths.reasoning - 2)}</Text>
      </Box>
      <Box width={colWidths.total} justifyContent="flex-end">
        <Text color={isSelected ? COLORS.selected : COLORS.total} bold>{padLeft(fmt(stats.total), colWidths.total - 2)}</Text>
      </Box>
    </Box>
  );
}

interface TableViewProps {
  sortedModels: [string, ModelStats][];
  total: ModelStats;
  selectedIndex: number;
  humanReadable: boolean;
  colWidths: { model: number; input: number; output: number; cached: number; reasoning: number; total: number };
}

function TableView({ sortedModels, total, selectedIndex, humanReadable, colWidths }: TableViewProps) {
  if (sortedModels.length === 0) {
    return (
      <Box padding={2} flexDirection="column" alignItems="center">
        <Text color="gray">No data available for selected period.</Text>
        <Text color="gray">Press 'm' to open Database Manager or 'r' to refresh.</Text>
      </Box>
    );
  }

  const fmt = (n: number) => humanReadable ? formatHumanReadable(n) : formatTokens(n);

  return (
    <Box flexDirection="column" minHeight={UI_CONSTANTS.MIN_TABLE_HEIGHT}>
      <Box marginBottom={1}>
        <Box width={colWidths.model}>
          <Text color={COLORS.header} bold>Model</Text>
        </Box>
        <Box width={colWidths.input} justifyContent="flex-end">
          <Text color={COLORS.input} bold>Input</Text>
        </Box>
        <Box width={colWidths.output} justifyContent="flex-end">
          <Text color={COLORS.output} bold>Output</Text>
        </Box>
        <Box width={colWidths.cached} justifyContent="flex-end">
          <Text color={COLORS.cached} bold>Cached</Text>
        </Box>
        <Box width={colWidths.reasoning} justifyContent="flex-end">
          <Text color={COLORS.total} bold>Reason</Text>
        </Box>
        <Box width={colWidths.total} justifyContent="flex-end">
          <Text color={COLORS.total} bold>Total</Text>
        </Box>
      </Box>

      <Box height={1} borderStyle="single" borderColor={COLORS.border} />

      <Box flexDirection="column" marginY={1}>
        {sortedModels.map(([model, stats], i) => (
          <ModelRow
            key={model}
            model={model}
            stats={stats}
            isSelected={i === selectedIndex}
            humanReadable={humanReadable}
            colWidths={colWidths}
          />
        ))}
      </Box>

      <Box height={1} borderStyle="single" borderColor={COLORS.border} />

      <Box marginTop={1}>
        <Box width={colWidths.model}>
          <Text color={COLORS.highlight} bold>TOTAL</Text>
        </Box>
        <Box width={colWidths.input} justifyContent="flex-end">
          <Text color={COLORS.input} bold>{padLeft(fmt(total.input), colWidths.input - 2)}</Text>
        </Box>
        <Box width={colWidths.output} justifyContent="flex-end">
          <Text color={COLORS.output} bold>{padLeft(fmt(total.output), colWidths.output - 2)}</Text>
        </Box>
        <Box width={colWidths.cached} justifyContent="flex-end">
          <Text color={COLORS.cached} bold>{padLeft(fmt(total.cached), colWidths.cached - 2)}</Text>
        </Box>
        <Box width={colWidths.reasoning} justifyContent="flex-end">
          <Text color={COLORS.total} bold>{padLeft(fmt(total.reasoning), colWidths.reasoning - 2)}</Text>
        </Box>
        <Box width={colWidths.total} justifyContent="flex-end">
          <Text color={COLORS.highlight} bold>{padLeft(fmt(total.total), colWidths.total - 2)}</Text>
        </Box>
      </Box>
    </Box>
  );
}

export default function App() {
  const { exit } = useApp();
  const { stdout } = useStdout();
  const terminalWidth = stdout?.columns || 80;
  const colWidths = useMemo(() => calculateColumnWidths(terminalWidth), [terminalWidth]);
  
  const [periodIndex, setPeriodIndex] = useState(3);
  const [data, setData] = useState<DayStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [humanReadable, setHumanReadable] = useState(false);
  const [showDbManager, setShowDbManager] = useState(false);
  const [selectedDbs, setSelectedDbs] = useState<DbConfig[]>([]);
  const [rebuilding, setRebuilding] = useState(false);

  const builder = React.useMemo(() => new StatsBuilder(), []);

  useEffect(() => {
    return () => {
      builder.close();
    };
  }, [builder]);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    setSelectedIndex(0);
    try {
      const result = builder.getStatsForPeriod(PERIODS[periodIndex]);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [builder, periodIndex]);

  useEffect(() => {
    const selectedDbs = getSelectedDatabases();
    if (selectedDbs.length > 0) {
      try {
        const cachedIds = builder.getCachedDatabaseIds();
        const missingIds = selectedDbs.filter(db => !cachedIds.includes(db.id));
        
        if (missingIds.length > 0) {
          setRebuilding(true);
          setLoading(true);
          const success = builder.rebuildAll();
          setRebuilding(false);
          if (!success) {
            setError(builder.getError() || 'Failed to build cache');
            setShowDbManager(true);
            setLoading(false);
            return;
          }
        }
        
        setSelectedDbs(selectedDbs);
        loadData();
      } catch (err) {
        setError('Cache schema mismatch. Please rebuild.');
        setShowDbManager(true);
        setLoading(false);
      }
    } else {
      setLoading(false);
      setShowDbManager(true);
    }
  }, [builder, loadData]);

  const aggregatedData = useMemo(() => aggregateStats(data), [data]);
  const { total, sessionCount } = aggregatedData;
  
  const sortedModels = useMemo(() => 
    Array.from(aggregatedData.models.entries()).sort((a, b) => b[1].total - a[1].total),
    [aggregatedData.models]
  );
  
  const maxIndex = Math.max(0, sortedModels.length - 1);
  const maxIndexRef = useRef(0);
  maxIndexRef.current = maxIndex;

  useEffect(() => {
    const maxIdx = Math.max(0, sortedModels.length - 1);
    if (selectedIndex > maxIdx) {
      setSelectedIndex(maxIdx);
    }
  }, [sortedModels.length, selectedIndex]);

  useInput((input, key) => {
    if (showDbManager) {
      return;
    }

    if (key.escape || input === 'q') {
      builder.close();
      exit();
    }
    if (key.leftArrow || input === 'h') {
      setPeriodIndex((i) => (i > 0 ? i - 1 : PERIODS.length - 1));
    }
    if (key.rightArrow || input === 'l') {
      setPeriodIndex((i) => (i < PERIODS.length - 1 ? i + 1 : 0));
    }
    if (key.upArrow || input === 'k') {
      setSelectedIndex((i) => Math.max(0, i - 1));
    }
    if (key.downArrow || input === 'j') {
      setSelectedIndex((i) => Math.min(maxIndexRef.current, i + 1));
    }
    if (input === '1') setPeriodIndex(0);
    if (input === '2') setPeriodIndex(1);
    if (input === '3') setPeriodIndex(2);
    if (input === '4') setPeriodIndex(3);
    if (input === '5') setPeriodIndex(4);
    if (input === 'r') {
      loadData();
    }
    if (input === 'n') {
      setHumanReadable((h) => !h);
    }
    if (input === 'm') {
      setShowDbManager(true);
    }
  });

  const handleDbSwitch = useCallback((selectedDbIds: string[]) => {
    const dbs = listDatabases().filter(db => selectedDbIds.includes(db.id));
    setSelectedDatabases(selectedDbIds);
    setSelectedDbs(dbs);
    setRebuilding(true);
    const success = builder.rebuildAll(true);
    setRebuilding(false);
    if (success) {
      setShowDbManager(false);
      setError(null);
      loadData();
    } else {
      setError(builder.getError() || 'Failed to rebuild cache for selected databases');
    }
  }, [builder, loadData]);

  const handleDbManagerClose = useCallback(() => {
    const dbs = getSelectedDatabases();
    if (dbs.length > 0) {
      setSelectedDbs(dbs);
      setShowDbManager(false);
      setError(null);
      loadData();
    }
  }, [loadData]);

  const period = PERIODS[periodIndex];

interface PeriodTabProps {
  period: Period;
  index: number;
  isActive: boolean;
}

const PeriodTab = memo(function PeriodTab({ period, index, isActive }: PeriodTabProps) {
  const bg: { backgroundColor?: BackgroundColor } = isActive && COLORS.bgSelected
    ? { backgroundColor: COLORS.bgSelected as BackgroundColor }
    : {};
  
  return (
    <Box
      key={period}
      paddingX={2}
      paddingY={1}
      borderStyle={isActive ? "double" : "round"}
      borderColor={isActive ? COLORS.selected : COLORS.border}
      {...bg}
    >
      <Text
        color={isActive ? 'white' : 'gray'}
        bold={isActive}
      >
        {index + 1}. {period.toUpperCase()}
      </Text>
    </Box>
  );
});

  if (showDbManager) {
    return <DatabaseManager onClose={handleDbManagerClose} onSwitchDb={handleDbSwitch} />;
  }

  return (
    <Box flexDirection="column" padding={1}>
      <Box 
        flexDirection="row" 
        justifyContent="space-between" 
        borderStyle="round" 
        borderColor={COLORS.border}
        paddingX={1}
        marginBottom={1}
      >
        <Text color="gray" dimColor>
          ↑/↓:nav | h/l:period | 1-5:quick | n:format | r:refresh | m:DBs | q:quit
        </Text>
        <Text color={humanReadable ? COLORS.toggle : 'gray'} bold={humanReadable}>
          {humanReadable ? '1.2k' : 'full'}
        </Text>
      </Box>

      <Box 
        flexDirection="row" 
        gap={1} 
        marginBottom={2}
        justifyContent="center"
      >
        {PERIODS.map((p, i) => (
          <PeriodTab
            key={p}
            period={p}
            index={i}
            isActive={i === periodIndex}
          />
        ))}
      </Box>

      {selectedDbs.length > 0 && (
        <Box marginBottom={1} flexDirection="column">
          <Box justifyContent="center">
            {selectedDbs.length === 1 ? (
              <>
                <Text color="gray">Database: </Text>
                <Text color={COLORS.db} bold>{selectedDbs[0].name}</Text>
                <Text color="gray"> ({selectedDbs[0].path})</Text>
              </>
            ) : (
              <>
                <Text color="gray">Aggregating from </Text>
                <Text color={COLORS.highlight} bold>{selectedDbs.length} databases</Text>
                <Text color="gray">: </Text>
                {selectedDbs.slice(0, 3).map((db, i) => (
                  <Text key={db.id} color={COLORS.db} bold>
                    {db.name}{i < Math.min(selectedDbs.length, 3) - 1 ? ', ' : ''}
                  </Text>
                ))}
                {selectedDbs.length > 3 && <Text color="gray">...</Text>}
              </>
            )}
          </Box>
          {selectedDbs.length > 1 && (
            <Box justifyContent="center" marginTop={1}>
              <Text color="gray" dimColor>
                (Data merged from: {selectedDbs.map(db => db.name).join(', ')})
              </Text>
            </Box>
          )}
        </Box>
      )}

      <Box 
        borderStyle="round" 
        borderColor={COLORS.border} 
        padding={1}
        minHeight={UI_CONSTANTS.MIN_CONTENT_HEIGHT}
      >
        {rebuilding ? (
          <Box justifyContent="center" paddingY={5}>
            <Text color="yellow">Rebuilding cache...</Text>
          </Box>
        ) : loading ? (
          <Box justifyContent="center" paddingY={5}>
            <Text color="yellow">Loading statistics...</Text>
          </Box>
        ) : error ? (
          <Box justifyContent="center" paddingY={5}>
            <Text color="red">Error: {error}</Text>
          </Box>
        ) : (
          <TableView 
            sortedModels={sortedModels} 
            total={total} 
            selectedIndex={selectedIndex} 
            humanReadable={humanReadable}
            colWidths={colWidths}
          />
        )}
      </Box>

      <Box 
        flexDirection="row" 
        justifyContent="space-between"
        borderStyle="round"
        borderColor={COLORS.border}
        paddingX={2}
        paddingY={1}
        marginTop={1}
      >
        <Box flexDirection="row" gap={4}>
          <Box>
            <Text color="gray">Sessions: </Text>
            <Text color={COLORS.highlight} bold>{sessionCount.toLocaleString()}</Text>
          </Box>
          <Box>
            <Text color="gray">Requests: </Text>
            <Text color={COLORS.highlight} bold>{total.count.toLocaleString()}</Text>
          </Box>
        </Box>
        <Box>
          <Text color="gray" dimColor>
            Period: <Text color={COLORS.selected} bold>{period.toUpperCase()}</Text>
          </Text>
        </Box>
      </Box>
    </Box>
  );
}