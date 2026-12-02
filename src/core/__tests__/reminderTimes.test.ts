import { describe, expect, it } from 'vitest';
import { reminderTimeLabel, setReminderTime } from '../diary/reminderTimes';

describe('Erinnerungszeiten', () => {
  it('benennt eine Zeit nach der Uhrzeit, nicht nach der Stelle in der Liste', () => {
    // nur eine Zeit um 20 Uhr ist „Abends“ (früher: „Morgens“, weil sie die erste war)
    expect(['20:00'].map(reminderTimeLabel)).toEqual(['Abends']);
    expect(['12:00', '20:00'].map(reminderTimeLabel)).toEqual(['Tagsüber', 'Abends']);
    expect(['07:30', '10:59', '11:00', '16:59', '17:00', '23:30', '02:00'].map(reminderTimeLabel)).toEqual(['Morgens', 'Morgens', 'Tagsüber', 'Tagsüber', 'Abends', 'Abends', 'Nachts']);
  });
  it('„weitere Zeit“ fügt wirklich eine Zeit hinzu, sortiert und ohne Doppelte', () => {
    expect(setReminderTime(['08:00', '20:00'], 2, '12:00')).toEqual(['08:00', '12:00', '20:00']);
    expect(setReminderTime(['08:00', '20:00'], 0, '21:00')).toEqual(['20:00', '21:00']);
    expect(setReminderTime(['08:00', '20:00'], 1, '')).toEqual(['08:00']);
    expect(setReminderTime(['08:00', '12:00'], 2, '12:00')).toEqual(['08:00', '12:00']);
  });
});
