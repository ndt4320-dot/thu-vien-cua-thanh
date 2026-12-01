/**
 * Google Apps Script (Phase 8 Hardened) - "Thư viện của Thành"
 *
 * Bảo mật Zero-Leak & Strict Allowlist:
 * - Chỉ truy xuất duy nhất FOLDER_ID khai báo cứng và thư mục con cấp 1 bên trong nó.
 * - Bỏ qua hoàn toàn mọi tham số URL truyền từ ngoài vào.
 * - Chỉ cho phép 3 định dạng tài liệu đọc an toàn: PDF, EPUB, Google Docs.
 * - Không xuất email chủ sở hữu, lịch sử sửa, hay FOLDER_ID trong JSON trả về.
 */

const FOLDER_ID = '1QVWHmFGb-B0jW8xBtt_RhNmsGPqgwf8v';
const DEFAULT_CATEGORY = 'Tài liệu chung';

const ALLOWED_MIME_TYPES = {
  'application/pdf': true,
  'application/epub+zip': true,
  'application/vnd.google-apps.document': true
};

function stripFileExtension(fileName) {
  return String(fileName || '')
    .replace(/\.(pdf|epub|gdoc|docx|doc)$/i, '')
    .trim();
}

function makeShortId(fileId) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(fileId),
    Utilities.Charset.UTF_8
  );
  let hex = '';
  for (let i = 0; i < 6; i++) {
    const byteVal = raw[i] < 0 ? raw[i] + 256 : raw[i];
    hex += ('0' + byteVal.toString(16)).slice(-2);
  }
  return hex;
}

function collectAllowedFiles(folder, categoryName, outList) {
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;

    const mimeType = String(file.getMimeType() || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES[mimeType]) continue;

    const fileId = file.getId();
    const rawName = file.getName();
    const title = stripFileExtension(rawName) || rawName;
    const updatedMs = file.getLastUpdated ? file.getLastUpdated().getTime() : 0;

    outList.push({
      id: makeShortId(fileId),
      title: title,
      category: categoryName,
      embedUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
      _updatedMs: updatedMs
    });
  }
}

function doGet() {
  try {
    const rootFolder = DriveApp.getFolderById(FOLDER_ID);
    const items = [];

    collectAllowedFiles(rootFolder, DEFAULT_CATEGORY, items);

    const subFolders = rootFolder.getFolders();
    while (subFolders.hasNext()) {
      const sub = subFolders.next();
      if (sub.isTrashed()) continue;
      const subCategory = String(sub.getName() || '').trim() || DEFAULT_CATEGORY;
      collectAllowedFiles(sub, subCategory, items);
    }

    items.sort(function (a, b) {
      if (b._updatedMs !== a._updatedMs) {
        return b._updatedMs - a._updatedMs;
      }
      return a.title.localeCompare(b.title, 'vi');
    });

    const sanitized = items.map(function (it) {
      return {
        id: it.id,
        title: it.title,
        category: it.category,
        embedUrl: it.embedUrl
      };
    });

    return ContentService
      .createTextOutput(JSON.stringify(sanitized))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput('[]')
      .setMimeType(ContentService.MimeType.JSON);
  }
}
