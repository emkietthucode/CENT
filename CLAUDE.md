# CLAUDE.md — CENT

## Mục tiêu
CENT là ứng dụng cá nhân theo dõi phim, TV và âm nhạc. Ưu tiên thay đổi nhỏ, an toàn, giữ nguyên hành vi hiện có và không làm lộ dữ liệu bí mật.

## Đọc trước khi sửa
1. Đọc `PROJECT_HISTORY.md` để nắm kiến trúc và lịch sử; nếu thay đổi code, thêm mục mới ở đầu Change History, không sửa lịch sử cũ.
2. Đọc file liên quan trực tiếp và type trong `types/index.ts`; không quét `node_modules`, `.next`, `.cache`, binary hoặc file môi trường.
3. `UI_sample/` chỉ là prototype tham khảo, không phải ứng dụng production. `scratch/` là thử nghiệm.

## Stack và cấu trúc
- Next.js 16 App Router, React 19, TypeScript 5.7; alias `@/*` trỏ về root.
- Tailwind CSS 4, shadcn-style/Radix trong `components/ui`, Lucide icons; giao diện dark mặc định.
- `app/`: Server Components, trang và Route Handlers; chỉ thêm `"use client"` khi cần state/effect/browser API.
- `components/`: UI nghiệp vụ; giữ primitive dùng chung trong `components/ui/` ổn định.
- `lib/`: tích hợp và data access; `types/index.ts`: shared contracts.
- Supabase lưu diary/watchlist/customization/cache; music dùng server-only service-role và Spotify session.
- Nguồn ngoài: TMDB, OMDb, NguonC, Spotify, MusicBrainz; Agregarr là nguồn dự phòng cho điểm IMDb.

## Luồng dữ liệu quan trọng
- Trang RSC fetch dữ liệu ban đầu rồi truyền vào Client Components; tránh gọi API server-only trực tiếp từ browser.
- TV được normalize về shape `TMDBMovie` (`name → title`, `first_air_date → release_date`). Giữ key định danh `${media_type}-${id}`.
- Rating: local cache → Supabase `omdb_cache` → OMDb → Agregarr; không gắn nhãn điểm TMDB thành IMDb.
- Diary/watchlist hiện dùng `STATIC_USER_ID`; đây là rủi ro legacy, không tự ý đổi auth/schema.
- Music: Spotify OAuth/session/token và Supabase service role chỉ chạy server; browser chỉ nhận account metadata và artists. Sync phải giữ các field user quản lý (`gender`, `progress`, `last_user_log_*`).

## Bảo mật và rủi ro
- Không đọc, in, commit hoặc chép giá trị từ `.env*`; chỉ nhắc tên biến. Không đưa service-role, Spotify secret, session secret hay token vào client/log/docs.
- Không thêm fallback API key hardcoded mới. Các fallback hiện có là nợ kỹ thuật; không nhân rộng.
- `next.config.mjs` bỏ qua lỗi TypeScript và `tsconfig` không strict: luôn chạy typecheck riêng, không coi build thành bằng chứng type-safe.
- `ratings-server.ts` ghi `omdb_local_cache.json`, `omdb-server.ts` đổi lần lượt các key OMDb: giữ cách ghi cache an toàn và không log giá trị key.
- API ngoài có rate limit và dữ liệu thiếu; giữ cache, pagination, retry/fallback và xử lý lỗi mềm.
- Thay đổi schema phải đồng bộ SQL, type, query và tài liệu setup; không chạy migration phá dữ liệu.

## Quy ước chỉnh sửa
- Theo style file hiện tại; code dùng English identifiers, comment/UI có thể Việt/Anh.
- Ưu tiên type cụ thể, `Promise.all` cho tác vụ độc lập, guard cho dữ liệu nullable và lỗi API.
- Không refactor diện rộng, đổi dependency, sửa generated/cache/prototype hoặc business logic ngoài phạm vi yêu cầu.
- Không sửa trực tiếp dữ liệu cache để “fix” hành vi. Không tạo test giả phụ thuộc mạng thật hoặc secret.
- Với Route Handler, validate input, trả status rõ ràng và không trả raw upstream payload ở production.

## Lệnh
```bash
npm run dev          # local; OAuth music dùng http://127.0.0.1:3000
npm run dev:lan
npm run lint
npx tsc --noEmit
npm run build
npm run start
```
Không có test runner trong `package.json`. Validation tối thiểu: lint/typecheck cho thay đổi nhỏ; thêm build khi sửa route, RSC, config hoặc trước deploy. Báo rõ lỗi có sẵn, đặc biệt từ `.next`/`UI_sample`, thay vì che giấu.

## Checklist hoàn tất
- Chỉ sửa file cần thiết; kiểm tra `git diff` để không lộ secret/cache.
- Chạy validation phù hợp và ghi kết quả thực tế.
- Kiểm tra server/client boundary, env names, nullable data và media type movie/TV.
- Nếu thay đổi code/kiến trúc, cập nhật `PROJECT_HISTORY.md` theo quy tắc append-only.
