# Thư viện của Thành

Thư viện đọc sách và truyện tranh PDF phong cách blog chữ tối giản, tự động đồng bộ trực tiếp từ Google Drive cho mọi thiết bị (không cần backend, không cần nút quản lý thủ công).

## Cấu trúc dự án

- `index.html`: Toàn bộ giao diện đọc thuần chữ (Sáng/Tối, Đọc tiếp, Đánh dấu đã đọc, Lọc Chưa đọc / Sách đã lưu, Sắp xếp tự nhiên theo tập, Trình đọc liền mạch 100dvh, Khổ rộng Truyện tranh / Khổ vừa Sách chữ, Chuyển Tập trước/Tập sau, Ghi chú cá nhân, Chia sẻ link `?book=[id]`, phím tắt `Esc`, `M`, `Alt+Left/Right`).
- `google-apps-script.js`: Mã Google Apps Script quét duy nhất thư mục `1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v` và các thư mục con cấp 1 (tên thư mục con tự động làm `category`).
- `books.json` & `vercel.json`: Bản dự phòng tĩnh nếu chưa gắn `DRIVE_SCANNER_URL`.

## Kích hoạt đồng bộ tự động từ Google Drive

1. Truy cập https://script.google.com bằng tài khoản Google chứa thư mục sách (`1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`) và tạo **Dự án mới**.
2. Dán toàn bộ nội dung file `google-apps-script.js` vào trình soạn thảo rồi lưu lại.
3. Chọn **Triển khai (Deploy) -> Triển khai mới (New deployment) -> Ứng dụng web (Web app)**:
   - **Thực thi dưới dạng (Execute as):** Tôi (`Me`)
   - **Người có quyền truy cập (Who has access):** Bất kỳ ai (`Anyone`)
4. Sao chép đường link Web App (`/exec`), mở file `index.html` và dán thay cho chuỗi `[DÁN_LINK_WEB_APP_GOOGLE_APPS_SCRIPT_CỦA_BẠN]` ở biến `DRIVE_SCANNER_URL`, rồi đẩy lên GitHub để Vercel tự cập nhật.

## Cách thêm sách/truyện mới hằng ngày

Chỉ cần tải file PDF vào thư mục gốc (hoặc tạo thư mục con đặt theo tên bộ truyện/thể loại bên trong `1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`) trên Google Drive. Mọi điện thoại và máy tính mở lại trang web sẽ tự động thấy danh sách mới nhất giống nhau 100%.
