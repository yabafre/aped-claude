declare module 'js-yaml' {
  export function load(input: string, opts?: Record<string, unknown>): any;
  export function dump(obj: unknown, opts?: Record<string, unknown>): string;
  const yaml: { load: typeof load; dump: typeof dump };
  export default yaml;
}
