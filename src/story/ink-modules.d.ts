/** `.ink` импортируется как скомпилированный JSON истории (см. src/story/inkPlugin.ts). */
declare module '*.ink' {
  const story: Record<string, unknown>;
  export default story;
}

/** Сборка истории на другом языке: INCLUDE берутся из `<локаль>/`, без зеркала — русские (см. inkPlugin). */
declare module '*.ink?locale=en' {
  const story: Record<string, unknown>;
  export default story;
  /** Файлы, для которых нет зеркала перевода (подставлен русский). */
  export const fallbacks: string[];
}
