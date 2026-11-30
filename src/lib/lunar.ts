import KoreanLunarCalendar from 'korean-lunar-calendar';

import type { YMD } from './dates';

/** 음력 → 양력 (한국천문연구원 기준). 변환할 수 없는 날짜면 null */
export function lunarToSolarExact(lunar: YMD, leapMonth: boolean): YMD | null {
  const cal = new KoreanLunarCalendar();
  if (!cal.setLunarDate(lunar.y, lunar.m, lunar.d, leapMonth)) return null;
  const s = cal.getSolarCalendar();
  return { y: s.year, m: s.month, d: s.day };
}

/**
 * 매년 돌아오는 음력 기념일을 그해 양력 날짜로 바꾼다.
 * - 윤달 기념일인데 그해에 그 윤달이 없으면 평달로
 * - 그달이 작은달(29일)이라 30일이 없으면 29일로
 */
export function lunarToSolarLenient(lunar: YMD, leapMonth: boolean): YMD | null {
  const tries: [number, boolean][] = [
    [lunar.d, leapMonth],
    [lunar.d, false],
    [29, leapMonth],
    [29, false],
  ];
  for (const [d, leap] of tries) {
    if (d > lunar.d) continue;
    const s = lunarToSolarExact({ ...lunar, d }, leap);
    if (s) return s;
  }
  return null;
}

/** 양력 → 음력. 변환할 수 없으면 null */
export function solarToLunar(solar: YMD): { lunar: YMD; leapMonth: boolean } | null {
  const cal = new KoreanLunarCalendar();
  if (!cal.setSolarDate(solar.y, solar.m, solar.d)) return null;
  const l = cal.getLunarCalendar();
  return { lunar: { y: l.year, m: l.month, d: l.day }, leapMonth: !!l.intercalation };
}

export function formatLunar(lunar: YMD, leapMonth: boolean, withYear = false): string {
  const md = `${leapMonth ? '윤' : ''}${lunar.m}월 ${lunar.d}일`;
  return withYear ? `음력 ${lunar.y}년 ${md}` : `음력 ${md}`;
}
