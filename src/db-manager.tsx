import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Box, Text, useInput, useStdout } from 'ink';
import { 
  listDatabases, 
  addDatabase, 
  removeDatabase, 
  setSelectedDatabases,
  getConfigDirPath,
  type DbConfig 
} from './config.js';
import { COLORS, UI_CONSTANTS } from './colors.js';

type BackgroundColor = 'black' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white' | 'gray' | 'grey';

type ManagerMode = 'list' | 'add';

interface DbManagerProps {
  onClose: () => void;
  onSwitchDb: (selectedDbIds: string[]) => void;
}

export default function DatabaseManager({ onClose, onSwitchDb }: DbManagerProps) {
  const { stdout } = useStdout();
  const terminalWidth = stdout?.columns || 80;
  
  const [databases, setDatabases] = useState<DbConfig[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [mode, setMode] = useState<ManagerMode>('list');
  const [inputName, setInputName] = useState('');
  const [inputPath, setInputPath] = useState('');
  const [focusedField, setFocusedField] = useState<'name' | 'path'>('name');
  const [message, setMessage] = useState('');
  const [showHelp, setShowHelp] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  
  const messageTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const databasesRef = useRef<DbConfig[]>([]);
  databasesRef.current = databases;

  const showMessage = useCallback((msg: string) => {
    if (messageTimeoutRef.current) {
      clearTimeout(messageTimeoutRef.current);
    }
    setMessage(msg);
    messageTimeoutRef.current = setTimeout(() => setMessage(''), UI_CONSTANTS.MESSAGE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (messageTimeoutRef.current) {
        clearTimeout(messageTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    refreshDatabases();
  }, []);

  const refreshDatabases = useCallback(() => {
    setLoading(true);
    const dbs = listDatabases();
    setDatabases(dbs);
    setHighlightedIndex(prev => {
      if (prev >= dbs.length) {
        return Math.max(0, dbs.length - 1);
      }
      return prev;
    });
    setLoading(false);
  }, []);

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    const allIds = databasesRef.current.map(db => db.id);
    setSelectedIds(new Set(allIds));
    showMessage(`Selected all ${allIds.length} databases`);
  }, [showMessage]);

  const selectNone = useCallback(() => {
    setSelectedIds(new Set());
    showMessage('Cleared selection');
  }, [showMessage]);

  const applySelection = useCallback(() => {
    const ids = Array.from(selectedIds);
    setSelectedDatabases(ids);
    return ids;
  }, [selectedIds]);

  useInput((input, key) => {
    if (loading) return;
    
    if (key.escape || input === 'q') {
      if (pendingDelete) {
        setPendingDelete(null);
        showMessage('Delete cancelled');
        return;
      }
      
      if (mode === 'list') {
        if (selectedIds.size > 0) {
          applySelection();
          onClose();
        } else {
          showMessage('Please select at least one database');
        }
      } else {
        setMode('list');
        setInputName('');
        setInputPath('');
        setMessage('');
        setFocusedField('name');
      }
      return;
    }

    if (mode === 'list') {
      if (input === 'd' && databasesRef.current.length > 0) {
        const dbToDelete = databasesRef.current[highlightedIndex];
        if (dbToDelete) {
          if (pendingDelete === dbToDelete.id) {
            setPendingDelete(null);
            removeDatabase(dbToDelete.id);
            showMessage(`Removed: ${dbToDelete.name}`);
            refreshDatabases();
          } else {
            setPendingDelete(dbToDelete.id);
            showMessage(`Press 'd' again to delete "${dbToDelete.name}", any other key to cancel`);
          }
        }
        return;
      }
      
      if (pendingDelete) {
        setPendingDelete(null);
      }
      
      if (key.upArrow || input === 'k') {
        setHighlightedIndex(i => Math.max(0, i - 1));
      }
      if (key.downArrow || input === 'j') {
        setHighlightedIndex(i => Math.min(databasesRef.current.length - 1, i + 1));
      }
      if (input === ' ') {
        const db = databasesRef.current[highlightedIndex];
        if (db) {
          toggleSelection(db.id);
        }
      }
      if (input === 'a') {
        setMode('add');
        setFocusedField('name');
      }
      if (input === 's') {
        if (selectedIds.size > 0) {
          setLoading(true);
          onSwitchDb(applySelection());
        } else {
          showMessage('Please select at least one database (Space to select)');
        }
      }
      if (input === 'A') {
        selectAll();
      }
      if (input === 'N') {
        selectNone();
      }
      if (input === '?') {
        setShowHelp(h => !h);
      }
    } else if (mode === 'add') {
      if (key.return) {
        const trimmedName = inputName.trim();
        const trimmedPath = inputPath.trim();
        if (trimmedName && trimmedPath) {
          try {
            const newDb = addDatabase(trimmedName, trimmedPath);
            showMessage(`Added: ${newDb.name}`);
            setMode('list');
            setInputName('');
            setInputPath('');
            setFocusedField('name');
            refreshDatabases();
            toggleSelection(newDb.id);
          } catch (err) {
            showMessage(`Error: ${err instanceof Error ? err.message : 'Failed to add'}`);
          }
        } else {
          showMessage('Name and path are required');
        }
      } else if (key.backspace || key.delete) {
        if (focusedField === 'path' && inputPath) {
          setInputPath(p => p.slice(0, -1));
        } else if (focusedField === 'name' && inputName) {
          setInputName(n => n.slice(0, -1));
        }
      } else if (key.tab) {
        setFocusedField(f => f === 'name' ? 'path' : 'name');
      } else if (input && !key.ctrl && !key.meta && !key.escape) {
        if (focusedField === 'name') {
          setInputName(n => n + input);
        } else {
          setInputPath(p => p + input);
        }
      }
    }
  });

  const configDir = getConfigDirPath();
  
  const nameWidth = Math.max(10, Math.min(UI_CONSTANTS.DB_NAME_MAX_WIDTH, Math.floor((terminalWidth - 30) * 0.3)));
  const pathWidth = Math.max(15, Math.min(UI_CONSTANTS.DB_PATH_MAX_WIDTH, Math.floor((terminalWidth - 30) * 0.6)));

  const visibleStartIndex = Math.max(0, highlightedIndex - Math.floor(UI_CONSTANTS.MAX_VISIBLE_ITEMS / 2));
  const visibleEndIndex = Math.min(databases.length, visibleStartIndex + UI_CONSTANTS.MAX_VISIBLE_ITEMS);
  const visibleDatabases = databases.slice(visibleStartIndex, visibleEndIndex);
  const hasMoreAbove = visibleStartIndex > 0;
  const hasMoreBelow = visibleEndIndex < databases.length;

  return (
    <Box flexDirection="column" padding={1} minHeight={25}>
      <Box marginBottom={1}>
        <Text color={COLORS.header} bold>
          Database Manager
        </Text>
        <Text color="gray"> - Config: {configDir}</Text>
      </Box>

      {showHelp && mode === 'list' && (
        <Box marginBottom={1} flexDirection="column">
          <Text color={COLORS.hint} dimColor>
            Space: select | a: add | d: delete | s: apply | A: all | N: none | ↑/↓: move | ?: toggle help | q: back
          </Text>
          <Text color={COLORS.hint} dimColor>
            Selected: {selectedIds.size} database(s) | Use Space to select multiple databases for aggregation
          </Text>
        </Box>
      )}

      {message && (
        <Box marginBottom={1}>
          <Text color={message.includes('Error') || message.includes('Please') || message.includes('cancel') ? COLORS.danger : (message.includes('Press') ? COLORS.warning : COLORS.active)}>{message}</Text>
        </Box>
      )}

      <Box borderStyle="round" borderColor={COLORS.border} padding={1} flexDirection="column">
        {loading ? (
          <Box paddingY={2} justifyContent="center">
            <Text color="yellow">Loading...</Text>
          </Box>
        ) : mode === 'list' && (
          <>
            {databases.length === 0 ? (
              <Box paddingY={2}>
                <Text color="gray">No databases configured. Press 'a' to add one.</Text>
              </Box>
            ) : (
              <>
                <Box marginBottom={1}>
                  <Box width={4}><Text color={COLORS.header} bold></Text></Box>
                  <Box width={6}><Text color={COLORS.header} bold>✓</Text></Box>
                  <Box width={nameWidth}><Text color={COLORS.header} bold>Name</Text></Box>
                  <Box width={pathWidth}><Text color={COLORS.header} bold>Path</Text></Box>
                </Box>
                
                {hasMoreAbove && (
                  <Box>
                    <Text color={COLORS.hint} dimColor>  ... {visibleStartIndex} more above</Text>
                  </Box>
                )}
                
                {visibleDatabases.map((db, i) => {
                  const actualIndex = visibleStartIndex + i;
                  const isHighlighted = actualIndex === highlightedIndex;
                  const isSelected = selectedIds.has(db.id);
                  const isPendingDelete = pendingDelete === db.id;
                  const bg: { backgroundColor?: BackgroundColor } = isHighlighted && COLORS.bgSelected
                    ? { backgroundColor: COLORS.bgSelected as BackgroundColor }
                    : {};
                  
                  return (
                    <Box key={db.id} {...bg}>
                      <Box width={4}>
                        <Text color={isHighlighted ? COLORS.selected : 'gray'}>{isHighlighted ? '>' : ' '}</Text>
                      </Box>
                      <Box width={6}>
                        <Text color={isSelected ? COLORS.check : 'gray'}>
                          {isSelected ? '[✓]' : '[ ]'}
                        </Text>
                      </Box>
                      <Box width={nameWidth}>
                        <Text color={isPendingDelete ? COLORS.danger : (isSelected ? COLORS.active : (isHighlighted ? COLORS.selected : 'white'))} bold={isSelected}>
                          {db.name.length > nameWidth - 2 ? db.name.slice(0, nameWidth - 2) + '..' : db.name}
                        </Text>
                      </Box>
                      <Box width={pathWidth}>
                        <Text color={isHighlighted ? COLORS.selected : 'gray'}>
                          {db.path.length > pathWidth - 2 ? db.path.slice(0, pathWidth - 2) + '..' : db.path}
                        </Text>
                      </Box>
                    </Box>
                  );
                })}
                
                {hasMoreBelow && (
                  <Box>
                    <Text color={COLORS.hint} dimColor>  ... {databases.length - visibleEndIndex} more below</Text>
                  </Box>
                )}
              </>
            )}
          </>
        )}

        {mode === 'add' && (
          <Box flexDirection="column" gap={1}>
            <Text color={COLORS.header} bold>Add New Database</Text>
            <Box>
              <Text>Name: </Text>
              <Text 
                color={inputName ? 'white' : 'gray'} 
                {...(focusedField === 'name' && COLORS.bgSelected ? { backgroundColor: COLORS.bgSelected as BackgroundColor } : {})}
              >
                {inputName || 'Type name...'}
              </Text>
              {focusedField === 'name' && <Text color={COLORS.selected}>_</Text>}
            </Box>
            <Box>
              <Text>Path: </Text>
              <Text 
                color={inputPath ? 'white' : 'gray'} 
                {...(focusedField === 'path' && COLORS.bgSelected ? { backgroundColor: COLORS.bgSelected as BackgroundColor } : {})}
              >
                {inputPath || '/path/to/database.db'}
              </Text>
              {focusedField === 'path' && <Text color={COLORS.selected}>_</Text>}
            </Box>
            <Text color="gray" dimColor>Tab: switch field | Enter: add | Esc: cancel</Text>
          </Box>
        )}
      </Box>

      <Box marginTop={1}>
        <Text color="gray" dimColor>
          {selectedIds.size} of {databases.length} selected for aggregation
        </Text>
      </Box>
    </Box>
  );
}