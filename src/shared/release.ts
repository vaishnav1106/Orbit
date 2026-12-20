export const tools=['info','logs','diagnostics','backup','restore','restart','recover','repository','issues','releases','updates','notices','renderError'] as const
export type Tool=typeof tools[number]
export interface ReleaseInfo {
  version:string; channel:string; arch:string; commit:string; built:string; portable:boolean; packaged:boolean
}
export interface ToolResult {message:string; info?:ReleaseInfo; notes?:string}
