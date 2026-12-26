# NguonC Watch

`/watch` is the independent viewing catalog. Search, recently updated listings, pagination, movie metadata, server lists and episodes come exclusively from `https://phim.nguonc.com` using its public API. `/watch/[slug]` uses the provider's exact slug. There is no TMDB matching, Supabase query or database write in this flow.

- Catalog: `/api/films/phim-moi-cap-nhat?page=…`
- Search: `/api/films/search?keyword=…&page=…`
- Detail and episodes: `/api/film/{slug}`
- Provider documentation: https://phim.nguonc.com/api-document

Metadata is fetched server-side with a 30-minute Next.js cache and a 15-second timeout. Video and posters load from the provider, not through Vercel or Supabase. No new environment variables or migrations are required.

The provider embed is preferred. If direct HLS is available, users can switch to native/HLS.js playback. Source restrictions, expired streams and provider outages can still interrupt playback. Reload, alternate servers and an external source-player link are available. The application does not circumvent upstream restrictions or extract streams from embedded players.

The movie/TV tracking detail routes remain separate. Watch links are available in the main header and footer. Subtitles and local video are postponed and are not included in this flow; the earlier experimental subtitle routes and mixed TMDB player were removed.
