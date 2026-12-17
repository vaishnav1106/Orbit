export const getVersionChannel = 'orbit:get-version'

export interface OrbitApi {
  getVersion(): Promise<string>
}
