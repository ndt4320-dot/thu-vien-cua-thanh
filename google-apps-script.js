/**
 * Google Apps Script - Quét tự động thư mục sách cho "Thư viện của Thành"
 *
 * Phạm vi: CHỈ quét các file nằm trực tiếp trong FOLDER_ID bên dưới.
 * Tuyệt đối không truy cập thư mục gốc, thư mục khác, không tải/sửa/xóa file.
 *
 * Cách triển khai:
 * 1. Vào https://script.google.com -> Dự án mới -> dán toàn bộ code này.
 * 2. Nhấn Triển khai (Deploy) -> Triển khai mới (New deployment) -> Ứng dụng web (Web app).
 *    - Thực thi dưới dạng (Execute as): Tôi (Me)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 3. Sao chép URL Web App (dạng https://script.google.com/macros/s/.../exec)
 *    và dán vào biến môi trường DRIVE_SCANNER_URL trên Vercel.
 */

const FOLDER_ID = '1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v';

function stripFileExtension(fileName) {
  return String(fileName || '')
    .replace(/\.(pdf|docx|doc|epub|txt|mobi|azw3|pptx|ppt|xlsx|xls)$/i, '')
    .trim();
}

function doGet() {
  try {
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const files = folder.getFiles();
    const items = [];

    while (files.hasNext()) {
      const file = files.next();
      if (file.isTrashed()) continue;

      const fileId = file.getId();
      const rawName = file.getName();
      const title = stripFileExtension(rawName) || rawName;

      items.push({
        fileId: fileId,
        title: title,
        embedUrl: 'https://drive.google.com/file/d/' + fileId + '/preview'
      });
    }

    items.sort(function (a, b) {
      return a.title.localeCompare(b.title, 'vi');
    });

    const payload = {
      ok: true,
      folderId: FOLDER_ID,
      count: items.length,
      scannedAt: new Date().toISOString(),
      files: items
    };

    return ContentService
      .createTextOutput(JSON.stringify(payload))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    const errorPayload = {
      ok: false,
      error: err && err.message ? err.message : String(err)
    };
    return ContentService
      .createTextOutput(JSON.stringify(errorPayload))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
