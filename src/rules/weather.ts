/**
 * Погода текущей локации (docs/story/chapters.md §2.5, §7.5): `storm` в зоне гл. 5, иначе нет.
 * Ставит движок зон при входе в локацию (src/world/zoneState.ts → setWeather), читает бой
 * (`getWeather()`: буря — −3 к полю зрения, −10 к стрельбе дальше 6 клеток). Чистый TS, без Phaser.
 * Не сохраняется: при загрузке выставляется заново по текущей локации.
 */
export type Weather = 'storm' | null;

let current: Weather = null;

export function setWeather(w: Weather): void {
  current = w;
}

export function getWeather(): Weather {
  return current;
}
