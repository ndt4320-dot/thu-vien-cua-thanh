/**
 * Google Apps Script - Quét tự động thư mục sách cho "Thư viện của Thành"
 *
 * Phạm vi:
 * - Quét các file nằm trực tiếp trong FOLDER_ID gốc (gán category = "Tài liệu chung").
 * - Quét thêm các thư mục con cấp 1 nằm bên trong FOLDER_ID gốc, lấy tên thư mục con làm category.
 * - Tuyệt đối không truy cập thư mục khác, không tải/sửa/xóa file.
 *
 * Cách triển khai:
 * 1. Vào https://script.google.com -> mở dự án cũ (hoặc tạo mới) -> dán toàn bộ code này.
 * 2. Nhấn Triển khai (Deploy) -> Quản lý các bản triển khai -> tạo phiên bản mới (hoặc Triển khai mới -> Web app).
 *    - Thực thi dưới dạng (Execute as): Tôi (Me)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 3. Đảm bảo URL Web App (/exec) đã được gắn vào biến DRIVE_SCANNER_URL trên Vercel.
 */

const FOLDER_ID = '1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v';
const DEFAULT_CATEGORY = 'Tài liệu chung';

function stripFileExtension(fileName) {
  return String(fileName || '')
    .replace(/\.(pdf|docx|doc|epub|txt|mobi|azw3|pptx|ppt|xlsx|xls)$/i, '')
    .trim();
}

function collectFilesInFolder(folder, categoryName, fromSubfolder, outList) {
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;

    const fileId = file.getId();
    const rawName = file.getName();
    const title = stripFileExtension(rawName) || rawName;
    const updatedMs = file.getLastUpdated ? file.getLastUpdated().getTime() : 0;

    outList.push({
      fileId: fileId,
      title: title,
      category: categoryName,
      fromSubfolder: fromSubfolder,
      updatedMs: updatedMs,
      embedUrl: 'https://drive.google.com/file/d/' + fileId + '/preview'
    });
  }
}

function doGet() {
  try {
    const rootFolder = DriveApp.getFolderById(FOLDER_ID);
    const items = [];

    // 1. Quet file truc tiep trong thu muc goc
    collectFilesInFolder(rootFolder, DEFAULT_CATEGORY, false, items);

    // 2. Quet cac thu muc con cap 1 ben trong thu muc goc
    const subFolders = rootFolder.getFolders();
    while (subFolders.hasNext()) {
      const sub = subFolders.next();
      if (sub.isTrashed()) continue;
      const subCategory = String(sub.getName() || '').trim() || DEFAULT_CATEGORY;
      collectFilesInFolder(sub, subCategory, true, items);
    }

    // Sap xep theo thoi gian cap nhat moi nhat truoc
    items.sort(function (a, b) {
      if (b.updatedMs !== a.updatedMs) {
        return b.updatedMs - a.updatedMs;
      }
      return a.title.localeCompare(b.title, 'vi');
    });

    const cleanFiles = items.map(function (it) {
      return {
        id: it.fileId,
        fileId: it.fileId,
        title: it.title,
        category: it.category,
        fromSubfolder: it.fromSubfolder,
        embedUrl: it.embedUrl
      };
    });

    const payload = {
      ok: true,
      folderId: FOLDER_ID,
      count: cleanFiles.length,
      scannedAt: new Date().toISOString(),
      files: cleanFiles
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
