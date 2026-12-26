# Music catalog setup

`/music` uses MusicBrainz for artist search and release metadata. During sync, an existing Spotify artist is linked to a MusicBrainz ID only when MusicBrainz has a direct relationship to that exact Spotify artist URL. Artists without a verified URL relationship are reported as unmatched. Existing releases and tracked release IDs are retained.

## Database update

Run `supabase-music-musicbrainz.sql` once in the Supabase SQL editor before deploying the new code. It adds nullable MusicBrainz IDs and a unique index without deleting existing rows. New installs can use `supabase-schema.sql`.

The schema still uses the legacy `spotify_artist_id` field as a required identifier. New MusicBrainz artists receive a namespaced value (`mb_<MBID>`) in that field; their actual MusicBrainz ID is stored separately. This avoids a destructive rewrite of existing data and constraints.

## API usage and I/O

MusicBrainz requires an identifying User-Agent and no more than one request per second per application/IP. CENT sends its repository URL as the default contact; `MUSICBRAINZ_USER_AGENT` can override it. The server serializes requests within each process and caches MusicBrainz GET responses for one hour. In a multi-instance deployment, the process-local queue is not a distributed rate limiter; keep the search and cron traffic low or introduce a shared queue before scaling.

The `/music` dashboard reads artist rows only. It loads a discography when the user opens a release picker or artist detail. Sync first looks up unmapped Spotify URLs in MusicBrainz batches, then reads a narrow artist list, compares one newest release row per artist, writes nothing when unchanged, and updates artist metadata/status in one write only when needed. Adding an artist and manual per-artist sync fetch and compare the full discography. Sync no longer calls Spotify for release data.

MusicBrainz release groups supply album/EP/single identity and first release date. Track counts remain empty when not verified; no placeholder data is presented as fact. Spotify metadata already stored for legacy artists remains intact.

Artist images are resolved when an artist is added or manually synced. MusicBrainz supplies an exact Spotify artist URL relationship; Spotify oEmbed supplies the thumbnail without a Web API token. The Spotify artist endpoint is a fallback when accessible, followed by the linked Wikidata image on Wikimedia Commons. The image URL and verified Spotify profile URL are stored in `follow_artists` beside the MusicBrainz ID; image files are not copied into Supabase. Manual sync can replace an older Wikimedia image with a Spotify thumbnail. Release covers use the MusicBrainz release-group Cover Art Archive URL and retain an existing Spotify cover when present. Missing covers display a local icon. Search results are cached for 15 minutes in the server process and browser session, with a short private HTTP cache; the full artist catalog stays in Supabase rather than cookies.

Kpop Wiki/Fandom can be used for manual reference, but its public API returned HTTP 403 during integration checks, so it is not part of the automatic sync path.

Spotify images remain hosted by Spotify; CENT stores only their URL and displays an artist profile link with Spotify's official white logo asset (`public/spotify-logo-white.svg`).
