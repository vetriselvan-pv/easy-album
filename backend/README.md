# Backend

Fastify API using MongoDB/Mongoose and private Cloudflare R2 storage. Copy `.env.example` to `.env` and provide real credentials before starting the API. Startup validates all required values with Zod.

## Storage requirements

- Keep the R2 bucket private and do not enable `r2.dev` access.
- Configure the bucket CORS policy to allow the web/mobile app origins to `PUT` objects with the signed `Content-Type` header.
- Upload authorization expires in 10 minutes and is signed for the expected content type and content length. The API accepts image files up to 50 MiB, in batches of at most 25.
- Original object keys are generated as `shoots/{shootId}/originals/{uuid}.{ext}`. Clients do not receive those keys in gallery responses.
- Grid and preview URLs point at `CDN_BASE_URL`; the Worker that authenticates and transforms those requests is a separate workspace phase.
- Original download URLs expire after five minutes and are issued only while the shoot is `PAID`.

Apply [`docs/r2-lifecycle.json`](docs/r2-lifecycle.json) to abort incomplete multipart uploads after one day. Archived-shoot expiry is intentionally not enabled: these objects use the required `shoots/{shootId}/originals/` key layout, and a broad 90-day prefix expiry would also delete active shoots. Add a dedicated archive bucket/prefix and migration policy before enabling that optional cleanup.

## API outline

- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`
- `POST /api/v1/shoots`, `GET /api/v1/shoots`, `GET/PATCH/DELETE /api/v1/shoots/:shootId`
- `PATCH /api/v1/shoots/:shootId/status`
- `POST /api/v1/shoots/share/:shareToken/access`, `GET /api/v1/shoots/client/:shootId`
- `POST /api/v1/photos/shoots/:shootId/presign`, `POST /api/v1/photos/shoots/:shootId/:photoId/confirm`
- `GET /api/v1/selections/client/:shootId`, `PUT /api/v1/selections/client/:shootId/:photoId`, `POST /api/v1/selections/client/:shootId/submit`
- `GET /api/v1/selections/shoots/:shootId` exports selected filenames.
- `GET /api/v1/photos/client/:shootId/downloads` returns paid-shoot original download URLs.