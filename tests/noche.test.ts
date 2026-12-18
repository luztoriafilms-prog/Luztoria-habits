import { describe, expect, it } from 'vitest';
import { bedMoment, nightChoices, nightPhase, wakeDayOf, wakeMoment } from '../src/domain/night';

const at = (s: string) => new Date(s);
const none = () => undefined;

describe('la noche de dormir', () => {
  it('acostarse de noche cuenta para el día siguiente; de madrugada, para ese mismo día', () => {
    expect(wakeDayOf(at('2026-12-17T22:30:00').getTime())).toBe('2026-12-18');
    expect(wakeDayOf(at('2026-12-17T19:00:00').getTime())).toBe('2026-12-18');
    expect(wakeDayOf(at('2026-12-18T02:00:00').getTime())).toBe('2026-12-18');
  });

  it('a las 2 a. m. tocó «Me acuesto»: sigue acostado hasta que marque que se despertó', () => {
    const start = at('2026-12-18T02:00:00').getTime();
    const p = nightPhase(at('2026-12-18T09:10:00'), start, none);
    expect(p).toEqual({ kind: 'inBed', wakeDay: '2026-12-18', bed: '02:00' });
  });

  it('ya anotado: de día muestra lo que durmió', () => {
    const start = at('2026-12-18T02:00:00').getTime();
    const p = nightPhase(at('2026-12-18T10:00:00'), start, (d) => (d === '2026-12-18' ? { bed: '02:00', wake: '09:10' } : undefined));
    expect(p.kind).toBe('done');
  });

  it('de día sin nada anotado, pide la hora; a las 6 p. m. vuelve «Me acuesto» para el día siguiente', () => {
    expect(nightPhase(at('2026-12-18T11:00:00'), null, none)).toEqual({ kind: 'missing', wakeDay: '2026-12-18' });
    expect(nightPhase(at('2026-12-18T19:00:00'), null, none)).toEqual({ kind: 'evening', wakeDay: '2026-12-19' });
    expect(nightPhase(at('2026-12-19T01:00:00'), null, none)).toEqual({ kind: 'evening', wakeDay: '2026-12-19' });
  });

  it('acostado a las 7 p. m. y arriba a las 6 a. m.: una sola noche, del día siguiente', () => {
    const start = at('2026-12-18T19:00:00').getTime();
    expect(nightPhase(at('2026-12-19T06:00:00'), start, none)).toEqual({ kind: 'inBed', wakeDay: '2026-12-19', bed: '19:00' });
    expect(bedMoment('2026-12-19', '19:00')).toBe(start);
    expect(wakeMoment('2026-12-19', '06:00')).toBe(at('2026-12-19T06:00:00').getTime());
  });

  it('si nunca marcó que se despertó, avisa que se le olvidó', () => {
    const start = at('2026-12-17T23:00:00').getTime();
    expect(nightPhase(at('2026-12-18T20:00:00'), start, none)).toEqual({ kind: 'forgot', wakeDay: '2026-12-18', bed: '23:00' });
  });

  it('a mano solo se puede anotar hoy o ayer (y la noche en curso)', () => {
    expect(nightChoices(at('2026-12-18T10:00:00'))).toEqual(['2026-12-18', '2026-12-17']);
    expect(nightChoices(at('2026-12-18T23:00:00'), '2026-12-19')).toEqual(['2026-12-19', '2026-12-18', '2026-12-17']);
  });
});
