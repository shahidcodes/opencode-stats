export interface TokenData {
  total: number;
  input: number;
  output: number;
  reasoning: number;
  cache: {
    read: number;
    write: number;
  };
}

export interface MessageData {
  role: string;
  time: {
    created: number;
    completed?: number;
  };
  modelID?: string;
  providerID?: string;
  tokens?: TokenData;
}

export interface DayStats {
  date: string;
  models: Map<string, ModelStats>;
  total: ModelStats;
}

export interface ModelStats {
  input: number;
  output: number;
  cached: number;
  reasoning: number;
  total: number;
  count: number;
}

export type Period = 'day' | 'week' | 'month' | 'year' | 'lifetime';
