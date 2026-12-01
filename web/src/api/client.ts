const BASE_URL = import.meta.env.VITE_API_URL

type Params = Record<string, string | number | undefined>

export async function getJson<T>(path: string, params: Params = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(path, BASE_URL)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${url.pathname}`)
  }
  return response.json() as Promise<T>
}
