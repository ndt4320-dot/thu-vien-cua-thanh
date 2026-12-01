# Thư viện của Thành

Hệ thống đọc truyện tranh và sách chữ PDF tốc độ cao phong cách blog chữ tối giản, phát trực tuyến (Streaming HTTP Range 64KB/chunk) trực tiếp từ **Google Cloud Storage (GCS)** bằng **PDF.js** — không cần backend, không cần Apps Script hay đồng bộ thủ công.

## Quy tắc tạo Bucket miễn phí (Google Cloud Always Free)

- **Vùng (Location type: Region):** Chọn 1 trong 3 vùng Mỹ thuộc gói Always Free: `us-central1`, `us-east1`, hoặc `us-west1`.
- **Storage class:** `Standard` (miễn phí **5 GB** lưu trữ / tháng và **100 GB** băng thông tải ra / tháng).
- **Quyền đọc công khai:** Cấp quyền `Storage Object Viewer` cho `allUsers` trên Bucket để web đọc được mục lục JSON và stream từng trang PDF.
- **Phân loại tự động:** File `.pdf` đặt trong thư mục con (ví dụ `One Piece/Tap 001.pdf`) tự động nhận `One Piece` làm thể loại; file nằm ngoài cùng nhận thể loại `"Tài liệu chung"`. Mọi định dạng khác ngoài `.pdf` đều bị bỏ qua.

## Cấu hình CORS cho Google Cloud Storage

Chạy đúng 1 dòng lệnh sau để bật HTTP Range Streaming cho PDF.js:

```bash
gcloud storage buckets update gs://[TEN_BUCKET_CUA_BAN] --cors-file=cors.json
```

## Kết nối Bucket với trang web

Mở file `index.html`, thay chuỗi `[TEN_BUCKET_CUA_BAN]` ở biến `GCS_BUCKET_NAME` bằng tên Bucket thật của bạn rồi đẩy lên GitHub để Vercel tự động cập nhật.
