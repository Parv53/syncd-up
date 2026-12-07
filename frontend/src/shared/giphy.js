import { GiphyFetch } from '@giphy/js-fetch-api'

const GIPHY_API_KEY = (import.meta.env.VITE_GIPHY_API_KEY || '').trim()
const gf = GIPHY_API_KEY ? new GiphyFetch(GIPHY_API_KEY) : null

const cache = new Map()

export function hasGiphyApiKey() {
    return Boolean(GIPHY_API_KEY)
}

function mapGiphyItem(item) {
    const previewUrl =
        item?.images?.fixed_width_small?.webp ||
        item?.images?.fixed_width_small?.url ||
        item?.images?.fixed_width?.webp ||
        item?.images?.fixed_width?.url ||
        item?.images?.original?.url ||
        ''

    const url =
        item?.images?.fixed_width?.webp ||
        item?.images?.fixed_width?.url ||
        item?.images?.downsized_medium?.url ||
        item?.images?.original?.url ||
        previewUrl

    return {
        id: item.id,
        title: (item.title || 'GIF').trim(),
        previewUrl,
        url,
    }
}

export async function fetchGiphyGifs(query = '', limit = 24) {
    if (!gf) {
        throw new Error('Missing VITE_GIPHY_API_KEY in frontend/.env')
    }

    const normalized = String(query || '').trim().toLowerCase()
    const cacheKey = `gifs:${normalized || '__trending__'}:${limit}`
    if (cache.has(cacheKey)) {
        return cache.get(cacheKey)
    }

    const res = normalized
        ? await gf.search(normalized, { type: 'gifs', limit, rating: 'g' })
        : await gf.trending({ type: 'gifs', limit, rating: 'g' })

    const gifs = (res?.data || [])
        .map(mapGiphyItem)
        .filter((g) => Boolean(g.url))

    cache.set(cacheKey, gifs)
    return gifs
}

export const fetchGiphyStickers = fetchGiphyGifs