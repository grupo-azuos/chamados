import { describe, expect, it } from 'vitest';

import { byAttention, notificationLook, timeAgo, unreadBadgeOf } from './notification-style.util';

const NOW = new Date('2026-11-07T12:00:00.000Z');

describe('notificationLook', () => {
  // feliz
  it('gives each level its own label, icon and accent', () => {
    expect(notificationLook('urgent')).toMatchObject({ label: 'Urgente', hue: 'red' });
    expect(notificationLook('important').tone.dot).toContain('bg-hue-yellow');
    expect(notificationLook('info').label).toBe('Novidade');
  });
});

describe('byAttention', () => {
  // feliz
  it('puts the urgent first and, inside the same level, the newest', () => {
    const items = [
      { id: 'a', severity: 'info' as const, createdAt: '2026-11-07T11:00:00.000Z' },
      { id: 'b', severity: 'urgent' as const, createdAt: '2026-11-06T10:00:00.000Z' },
      { id: 'c', severity: 'info' as const, createdAt: '2026-11-07T11:30:00.000Z' },
    ];

    expect(byAttention(items).map((item) => item.id)).toEqual(['b', 'c', 'a']);
  });

  // triste
  it('does not reorder the list it received', () => {
    const items = [{ id: 'a', severity: 'info' as const, createdAt: '2026-11-07T11:00:00.000Z' }];

    expect(byAttention(items)).not.toBe(items);
  });
});

describe('timeAgo', () => {
  // feliz
  it('speaks like a person: now, minutes, hours, yesterday, days', () => {
    expect(timeAgo('2026-11-07T11:59:40.000Z', NOW)).toBe('agora');
    expect(timeAgo('2026-11-07T11:55:00.000Z', NOW)).toBe('há 5 min');
    expect(timeAgo('2026-11-07T09:00:00.000Z', NOW)).toBe('há 3 h');
    expect(timeAgo('2026-11-06T09:00:00.000Z', NOW)).toBe('ontem');
    expect(timeAgo('2026-11-03T09:00:00.000Z', NOW)).toBe('há 4 dias');
  });

  // triste
  it('falls back to the date after a week', () => {
    expect(timeAgo('2026-10-20T15:00:00.000Z', NOW)).toBe('20/10/2026');
  });
});

describe('unreadBadgeOf', () => {
  // feliz
  it('shows the count, and 99+ past that', () => {
    expect(unreadBadgeOf(3)).toBe('3');
    expect(unreadBadgeOf(140)).toBe('99+');
  });

  // triste
  it('draws no badge when there is nothing unread', () => {
    expect(unreadBadgeOf(0)).toBeNull();
  });
});
