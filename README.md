# Thư viện của Thành

Ứng dụng web tối giản để lưu trữ và đọc sách trực tiếp qua đường dẫn Google Drive, triển khai trên GitHub + Vercel.

## Cấu trúc dự án

- `index.html`: Giao diện đọc sách và quản lý link-only (HTML/CSS/JS thuần, phong cách blog chữ tối giản, hỗ trợ điện thoại `100dvh`).
- `books.json`: Danh sách sách dạng mảng JSON (chỉ lưu link `https://drive.google.com/file/d/[ID]/preview`).
- `api/sync-books.js`: Vercel Serverless Function xác thực `ADMIN_PASS` và đồng bộ `books.json` lên GitHub qua Contents API.
- `vercel.json`: Tắt cache (`Cache-Control: no-store, max-age=0`) cho `/books.json`.

## Biến môi trường trên Vercel

Khi Import repo `ndt4320-dot/thu-vien-cua-thanh` vào Vercel, thiết lập các biến sau trong **Settings -> Environment Variables**:

- `ADMIN_PASS`: Mật khẩu xác nhận khi bấm **Lưu thay đổi** trên web.
- `GITHUB_TOKEN`: GitHub Personal Access Token (Fine-grained, quyền `Contents: Read and write` cho repo `thu-vien-cua-thanh`).
- `GITHUB_OWNER`: `ndt4320-dot`
- `GITHUB_REPO`: `thu-vien-cua-thanh`
- `GITHUB_BRANCH` *(tùy chọn, mặc định `main`)*

## Bảo trì định kỳ: Đồng bộ hàng loạt sách mới từ Google Drive

Folder Google Drive cố định của dự án:
- Folder ID: `1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`
- Link: `https://drive.google.com/drive/folders/1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v`

### Cách 1: Ra lệnh nhanh cho Agent (Drive MCP + GitHub CLI)

Mỗi khi bạn tải thêm nhiều sách mới lên đúng thư mục Google Drive ở trên, chỉ cần dán câu lệnh sau cho Agent:

```text
Hãy quét DUY NHẤT thư mục Google Drive có Folder ID 1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v (chỉ đọc danh sách file trực tiếp, không tải/sửa/xóa file).
So sánh File ID với books.json hiện tại: giữ nguyên toàn bộ sách cũ (không ghi đè tác giả/thể loại đã chỉnh sửa), chỉ bổ sung các file mới chưa có vào cuối mảng theo chuẩn:
{
  "id": "số thứ tự tăng dần",
  "title": "Tên file đã bỏ phần đuôi mở rộng",
  "author": "Đang cập nhật",
  "category": "Tài liệu chung",
  "embedUrl": "https://drive.google.com/file/d/[FILE_ID]/preview"
}
Sau đó kiểm tra cú pháp books.json bằng Node.js và dùng GitHub CLI (gh) cập nhật books.json lên nhánh main của repo ndt4320-dot/thu-vien-cua-thanh.
```

### Cách 2: Chạy thủ công qua CLI (`gdrive` + `node` + `gh`)

1. Lấy danh sách file trực tiếp trong thư mục:
   ```powershell
   gdrive readonly ls 1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v --json > drive-files.json
   ```
2. Gộp các file mới vào `books.json` (bỏ qua thư mục con và file đã tồn tại):
   ```powershell
   node -e "
   const fs = require('fs');
   const current = JSON.parse(fs.readFileSync('books.json', 'utf8'));
   const drive = JSON.parse(fs.readFileSync('drive-files.json', 'utf8'));
   const existingUrls = new Set(current.map(b => b.embedUrl));
   for (const f of drive) {
     if (f.mimeType === 'application/vnd.google-apps.folder') continue;
     const embedUrl = 'https://drive.google.com/file/d/' + f.id + '/preview';
     if (existingUrls.has(embedUrl)) continue;
     const title = String(f.name || '').replace(/\.[^.]+$/, '').trim();
     current.push({
       id: String(current.length + 1),
       title,
       author: 'Đang cập nhật',
       category: 'Tài liệu chung',
       embedUrl
     });
   }
   fs.writeFileSync('books.json', JSON.stringify(current, null, 2) + '\n', 'utf8');
   console.log('Total books:', current.length);
   "
   ```
3. Đẩy `books.json` lên GitHub bằng `gh` (Vercel tự deploy lại sau ~20 giây):
   ```powershell
   $sha = gh api repos/ndt4320-dot/thu-vien-cua-thanh/contents/books.json --jq ".sha"
   $b64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes((Resolve-Path "books.json")))
   @{ message = "chore(library): bulk sync books from Drive"; content = $b64; sha = $sha; branch = "main" } |
     ConvertTo-Json -Compress |
     gh api -X PUT repos/ndt4320-dot/thu-vien-cua-thanh/contents/books.json --input - --jq ".commit.sha"
   ```
