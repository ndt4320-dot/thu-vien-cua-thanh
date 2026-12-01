# Thư viện của Thành

Ứng dụng web phong cách blog chữ tối giản để lưu trữ và đọc sách trực tiếp qua Google Drive, triển khai trên GitHub + Vercel.

## Cấu trúc dự án

- `index.html`: Giao diện đọc sách tối giản 1 cột (Sáng/Tối, mục Đọc tiếp, Ghi chú theo từng cuốn, Chia sẻ link `?book=[id]`, nút Quét đồng bộ từ Google Drive, sửa tác giả/thể loại).
- `books.json`: Danh sách sách dạng mảng JSON (chỉ lưu link `https://drive.google.com/file/d/[ID]/preview`).
- `api/sync-books.js`: Vercel Serverless Function xác thực `ADMIN_PASS`, hỗ trợ:
  - `action: "auto-scan"`: Gọi `DRIVE_SCANNER_URL` để quét thư mục Drive, tự động giữ lại `author` và `category` của sách cũ, thêm sách mới, loại bỏ sách đã xóa trên Drive, rồi ghi đè `books.json` trên GitHub.
  - Lưu chỉnh sửa `author` / `category` từ giao diện web lên GitHub.
- `google-apps-script.js`: Mã Google Apps Script quét duy nhất thư mục `1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v` (file trực tiếp nhận thể loại `"Tài liệu chung"`, file nằm trong thư mục con cấp 1 tự động lấy tên thư mục con làm thể loại `category`) và trả về JSON.
- `vercel.json`: Tắt cache (`Cache-Control: no-store, max-age=0`) cho `/books.json`.

## Cài đặt Google Apps Script (Quét Drive tự động)

1. Truy cập https://script.google.com bằng tài khoản Google đang giữ thư mục sách (`1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`) và tạo **Dự án mới**.
2. Dán toàn bộ nội dung file `google-apps-script.js` vào trình soạn thảo rồi lưu lại.
3. Chọn **Triển khai (Deploy) -> Triển khai mới (New deployment) -> Ứng dụng web (Web app)**:
   - **Thực thi dưới dạng (Execute as):** Tôi (`Me`)
   - **Người có quyền truy cập (Who has access):** Bất kỳ ai (`Anyone`)
4. Cấp quyền đọc Drive khi được hỏi, sau đó sao chép URL Web App (`https://script.google.com/macros/s/.../exec`).
5. Dán URL đó vào biến môi trường `DRIVE_SCANNER_URL` trên Vercel rồi **Redeploy**.

## Biến môi trường trên Vercel

Thiết lập tại **Vercel Dashboard -> `thu-vien-cua-thanh` -> Settings -> Environment Variables**:

- `ADMIN_PASS`: Mật khẩu xác nhận khi bấm **Quét đồng bộ từ Google Drive** hoặc **Lưu thay đổi**.
- `GITHUB_TOKEN`: GitHub Personal Access Token (quyền `Contents: Read and write` cho repo `thu-vien-cua-thanh`).
- `GITHUB_OWNER`: `ndt4320-dot`
- `GITHUB_REPO`: `thu-vien-cua-thanh`
- `GITHUB_BRANCH` *(tùy chọn, mặc định `main`)*
- `DRIVE_SCANNER_URL`: URL Web App (`/exec`) từ Google Apps Script ở bước trên.

## Cách sử dụng hằng ngày

1. Tải sách mới lên thư mục Google Drive (`1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`).
2. Mở web **Thư viện của Thành**, bấm **Quét đồng bộ từ Google Drive** và nhập `ADMIN_PASS`.
3. Đợi khoảng 20 giây để Vercel cập nhật bản mới cho mọi thiết bị.
