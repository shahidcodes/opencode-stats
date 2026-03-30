import type { Period } from './types.js';

export function getPeriodBounds(period: Period): { startTime: number; endTime: number } {
  const now = new Date();
  const endTime = now.getTime();
  let startTime: number;

  switch (period) {
    case 'day':
      startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      break;
    case 'week': {
      const dayOfWeek = now.getDay();
      const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
      startTime = new Date(now.getFullYear(), now.getMonth(), diff).getTime();
      break;
    }
    case 'month':
      startTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      break;
    case 'year':
      startTime = new Date(now.getFullYear(), 0, 1).getTime();
      break;
    case 'lifetime':
      startTime = 0;
      break;
    default:
      startTime = 0;
  }

  return { startTime, endTime };
}

export function getISOWeekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = d.getDay();
  const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
  return new Date(d.getFullYear(), d.getMonth(), diff);
}

export function formatDateKey(date: Date, period: Period): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  switch (period) {
    case 'week':
      return `${year}-W${getWeekNumber(date)}`;
    case 'month':
      return `${year}-${month}`;
    case 'year':
      return `${year}`;
    default:
      return `${year}-${month}-${day}`;
  }
}

export function formatDisplayDate(dateKey: string, period: Period): string {
  switch (period) {
    case 'week': {
      const [year, week] = dateKey.split('-W');
      return `Week ${week}, ${year}`;
    }
    case 'month': {
      const [year, month] = dateKey.split('-');
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${monthNames[parseInt(month) - 1]} ${year}`;
    }
    case 'year':
      return dateKey;
    default:
      const [year, month, day] = dateKey.split('-');
      return `${year}-${month}-${day}`;
  }
}

function getWeekNumber(date: Date): number {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

export function formatTokens(num: number): string {
  return num.toLocaleString();
}

export function formatHumanReadable(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(2) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k';
  }
  return num.toString();
}
