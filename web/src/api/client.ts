const BASE_URL = import.meta.env.VITE_API_URL
if (!BASE_URL) throw new Error('VITE_API_URL is not set: configure it in .env.development or the host build settings')
type Params = Record<string, string | number | undefined>

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function getJson<T>(path: string, params: Params = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(path, BASE_URL)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new ApiError(response.status, `${response.status} ${response.statusText}: ${url.pathname}`)
  }
  return response.json() as Promise<T>
}
