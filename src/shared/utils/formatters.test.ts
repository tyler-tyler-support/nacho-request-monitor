import {
  formatLocalDateTime,
  formatDuration,
  getStatusCategory,
  getDurationColorClass,
} from './formatters';

describe('formatters', () => {
  describe('formatLocalDateTime', () => {
    it('formats timestamp as local date/time', () => {
      const ts = new Date('2024-01-15T10:30:00').getTime();
      const result = formatLocalDateTime(ts);
      expect(result).toMatch(/1\/15.*10:30/);
    });
  });

  describe('formatDuration', () => {
    it('formats durations >= 1000ms as seconds (rounded)', () => {
      expect(formatDuration(1234)).toBe('1s');
      expect(formatDuration(5000)).toBe('5s');
      expect(formatDuration(1500)).toBe('2s');
    });

    it('formats durations < 1000ms as milliseconds (rounded)', () => {
      expect(formatDuration(123)).toBe('123ms');
      expect(formatDuration(999)).toBe('999ms');
      expect(formatDuration(123.7)).toBe('124ms');
    });

    it('returns "—" for null duration', () => {
      expect(formatDuration(null)).toBe('—');
    });
  });

  describe('getStatusCategory', () => {
    it('categorizes 2xx status codes', () => {
      expect(getStatusCategory(200)).toBe('2xx');
      expect(getStatusCategory(201)).toBe('2xx');
      expect(getStatusCategory(204)).toBe('2xx');
    });

    it('categorizes 3xx status codes', () => {
      expect(getStatusCategory(301)).toBe('3xx');
      expect(getStatusCategory(302)).toBe('3xx');
      expect(getStatusCategory(304)).toBe('3xx');
    });

    it('categorizes 4xx status codes', () => {
      expect(getStatusCategory(400)).toBe('4xx');
      expect(getStatusCategory(404)).toBe('4xx');
      expect(getStatusCategory(429)).toBe('4xx');
    });

    it('categorizes 5xx status codes', () => {
      expect(getStatusCategory(500)).toBe('5xx');
      expect(getStatusCategory(502)).toBe('5xx');
      expect(getStatusCategory(503)).toBe('5xx');
    });
  });

  describe('getDurationColorClass', () => {
    it('returns "duration-very-slow" for 2x average', () => {
      expect(getDurationColorClass(2000, 1000)).toBe('duration-very-slow');
      expect(getDurationColorClass(3000, 1000)).toBe('duration-very-slow');
    });

    it('returns "duration-slow" for 1.5x average', () => {
      expect(getDurationColorClass(1500, 1000)).toBe('duration-slow');
      expect(getDurationColorClass(1800, 1000)).toBe('duration-slow');
    });

    it('returns "duration-fast" for 0.5x average or less', () => {
      expect(getDurationColorClass(500, 1000)).toBe('duration-fast');
      expect(getDurationColorClass(300, 1000)).toBe('duration-fast');
    });

    it('returns "duration-good" for 0.75x average or less', () => {
      expect(getDurationColorClass(750, 1000)).toBe('duration-good');
      expect(getDurationColorClass(600, 1000)).toBe('duration-good');
    });

    it('returns empty string for average duration', () => {
      expect(getDurationColorClass(1000, 1000)).toBe('');
      expect(getDurationColorClass(1200, 1000)).toBe('');
    });

    it('returns empty string for null values', () => {
      expect(getDurationColorClass(null, 1000)).toBe('');
      expect(getDurationColorClass(1000, null)).toBe('');
      expect(getDurationColorClass(null, null)).toBe('');
    });
  });
});
