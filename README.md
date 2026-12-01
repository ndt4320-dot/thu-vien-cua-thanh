# Thư viện của Thành

Thư viện đọc sách chữ và truyện tranh PDF miễn phí 100% (không cần thẻ ngân hàng/Billing), kết hợp **Google Drive (15GB miễn phí)** + **Vercel Range Streaming Proxy (`/api/pdf`)** + **Trình đọc PDF.js tự custom**.

## Kiến trúc hoạt động

- `index.html`: Giao diện blog chữ tối giản (`720px`) và Trình đọc PDF.js toàn màn hình (`100vw x 100dvh`) với 2 chế độ **Cuộn dọc (Truyện tranh)** (khoảng cách `0px`, `IntersectionObserver` tự giải phóng canvas xa) và **Từng trang (Sách chữ)** (chạm mép màn hình / mũi tên), 3 tông giấy đọc (Trắng / Giấy ấm / Đêm), 3 khổ trang (Tràn viền / Khổ rộng / Khổ blog), Zen Mode, tự lưu vị trí trang, ghi chú nổi và chia sẻ link `?book=[id]`.
- `/api/catalog` (Vercel Rewrite trong `vercel.json`): Gọi tới Google Apps Script Phiên bản 2 (đã khóa cứng thư mục `1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`, lọc nghiêm ngặt PDF/EPUB/Docs, không lộ `folderId` hay email).
- `api/pdf.js`: Vercel Serverless Range Streaming Proxy — chia nhỏ file PDF thành từng đoạn HTTP Range `256KB` (giới hạn tối đa `2MB`/request, không bao giờ chạm trần `4.5MB` của Vercel), tự xử lý màn hình xác nhận quét virus của Google Drive cho file lớn (> 100MB).
- `robots.txt` & HTTP Security Headers (`vercel.json`): Chặn index bot, chống nhúng trộm (`X-Frame-Options: DENY`, `CSP`), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.

## Cách thêm sách/truyện mới

1. Tải file `.pdf` vào thư mục **Thư viện sách của tui** trên Google Drive (`1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`) — hoặc tạo thư mục con cấp 1 đặt theo tên bộ truyện/thể loại bên trong đó.
2. Đảm bảo thư mục vẫn giữ quyền chia sẻ **Bất kỳ ai có đường liên kết đều có thể xem**.
3. Mở lại trang web trên điện thoại hoặc máy tính — mục lục tự động đồng bộ và đọc thẳng bằng trình đọc PDF.js custom.
