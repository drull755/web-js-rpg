/** `.ink` импортируется как скомпилированный JSON истории (см. src/story/inkPlugin.ts). */
declare module '*.ink' {
  const story: Record<string, unknown>;
  export default story;
}
