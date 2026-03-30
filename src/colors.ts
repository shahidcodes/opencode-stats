const NO_COLOR = process.env.NO_COLOR || process.env.TERM === 'dumb';

type ColorName = 
  | 'header' 
  | 'border' 
  | 'model' 
  | 'input' 
  | 'output' 
  | 'cached' 
  | 'total' 
  | 'highlight' 
  | 'selected' 
  | 'bgSelected' 
  | 'toggle' 
  | 'db' 
  | 'bgTab'
  | 'active'
  | 'danger'
  | 'hint'
  | 'check'
  | 'warning';

type Colors = Record<ColorName, string | undefined>;

const COLORS_WITH_COLOR: Colors = {
  header: 'cyan',
  border: 'gray',
  model: 'yellow',
  input: 'green',
  output: 'blue',
  cached: 'magenta',
  total: 'white',
  highlight: 'cyan',
  selected: 'cyan',
  bgSelected: 'gray',
  toggle: 'yellow',
  db: 'green',
  bgTab: 'gray',
  active: 'green',
  danger: 'red',
  hint: 'gray',
  check: 'green',
  warning: 'yellow',
};

const COLORS_NO_COLOR: Colors = {
  header: undefined,
  border: undefined,
  model: undefined,
  input: undefined,
  output: undefined,
  cached: undefined,
  total: undefined,
  highlight: undefined,
  selected: undefined,
  bgSelected: undefined,
  toggle: undefined,
  db: undefined,
  bgTab: undefined,
  active: undefined,
  danger: undefined,
  hint: undefined,
  check: undefined,
  warning: undefined,
};

export const COLORS: Colors = NO_COLOR ? COLORS_NO_COLOR : COLORS_WITH_COLOR;

export const UI_CONSTANTS = {
  MIN_TERMINAL_WIDTH: 40,
  TERMINAL_PADDING: 10,
  COLUMN_MODEL_SHARE: 0.6,
  COLUMN_TOKEN_SHARE: 0.4,
  MIN_COLUMN_WIDTHS: {
    model: 12,
    input: 8,
    output: 8,
    cached: 8,
    reasoning: 8,
    total: 8,
  },
  MIN_TABLE_HEIGHT: 15,
  MIN_CONTENT_HEIGHT: 20,
  MAX_VISIBLE_ITEMS: 10,
  MESSAGE_TIMEOUT_MS: 2000,
  DB_NAME_MAX_WIDTH: 20,
  DB_PATH_MAX_WIDTH: 40,
} as const;