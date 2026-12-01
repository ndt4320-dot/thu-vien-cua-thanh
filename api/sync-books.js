const crypto = require('crypto');

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{20,}$/;
const ALLOWED_DRIVE_HOSTS = new Set(['drive.google.com', 'docs.google.com']);

function extractDriveFileId(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (DRIVE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }

  if (!ALLOWED_DRIVE_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    return null;
  }

  const idParam = parsedUrl.searchParams.get('id');
  if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) {
    return idParam;
  }

  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/i,
    /\/d\/([a-zA-Z0-9_-]{10,})/i,
  ];

  for (const pattern of patterns) {
    const match = parsedUrl.pathname.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

function normalizeDriveUrl(input) {
  const fileId = extractDriveFileId(input);
  if (!fileId) return null;
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeBooks(rawBooks) {
  if (!Array.isArray(rawBooks)) {
    return { error: 'Dữ liệu books phải là một mảng JSON.' };
  }

  const cleaned = [];
  for (let i = 0; i < rawBooks.length; i++) {
    const item = rawBooks[i];
    if (!item || typeof item !== 'object') {
      return { error: `Phần tử sách thứ ${i + 1} không hợp lệ.` };
    }

    const title = String(item.title || '').trim();
    if (!title) {
      return { error: `Sách thứ ${i + 1} thiếu tiêu đề.` };
    }

    const normalizedUrl = normalizeDriveUrl(item.embedUrl || item.fileId || '');
    if (!normalizedUrl) {
      return { error: `Sách "${title}" có đường dẫn Google Drive không hợp lệ.` };
    }

    const author = String(item.author || '').trim() || 'Đang cập nhật';
    const category = String(item.category || '').trim() || 'Tài liệu chung';

    cleaned.push({
      id: String(i + 1),
      title,
      author,
      category,
      embedUrl: normalizedUrl,
    });
  }

  return { books: cleaned };
}

function mergeScannedWithExisting(scannedItems, existingBooks) {
  const existingMap = new Map();
  if (Array.isArray(existingBooks)) {
    for (const oldBook of existingBooks) {
      if (!oldBook || typeof oldBook !== 'object') continue;
      const normUrl = normalizeDriveUrl(oldBook.embedUrl || '');
      if (normUrl) {
        existingMap.set(normUrl, oldBook);
      }
    }
  }

  const seenUrls = new Set();
  const merged = [];
  let added = 0;
  let kept = 0;

  for (const item of scannedItems) {
    if (!item || typeof item !== 'object') continue;
    const normUrl = normalizeDriveUrl(item.embedUrl || item.fileId || '');
    if (!normUrl || seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    const prev = existingMap.get(normUrl);
    const title = String(item.title || (prev && prev.title) || '').trim();
    if (!title) continue;

    const scannedCategory = String(item.category || '').trim();
    const isFromSubfolder = Boolean(item.fromSubfolder) || (scannedCategory !== '' && scannedCategory !== 'Tài liệu chung');

    if (prev) {
      kept++;
      const resolvedCategory = isFromSubfolder
        ? (scannedCategory || 'Tài liệu chung')
        : (String(prev.category || '').trim() || 'Tài liệu chung');

      merged.push({
        id: String(merged.length + 1),
        title,
        author: String(prev.author || '').trim() || 'Đang cập nhật',
        category: resolvedCategory,
        embedUrl: normUrl,
      });
    } else {
      added++;
      merged.push({
        id: String(merged.length + 1),
        title,
        author: 'Đang cập nhật',
        category: scannedCategory || 'Tài liệu chung',
        embedUrl: normUrl,
      });
    }
  }

  let removed = 0;
  for (const oldUrl of existingMap.keys()) {
    if (!seenUrls.has(oldUrl)) removed++;
  }

  return { books: merged, added, removed, kept };
}

async function fetchExistingFromGithub(apiBase, branch, headers) {
  const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, {
    method: 'GET',
    headers,
  });

  if (getRes.status === 404) {
    return { sha: undefined, books: [] };
  }

  if (!getRes.ok) {
    const errBody = await getRes.text();
    const err = new Error(`Không thể đọc trạng thái books.json trên GitHub (HTTP ${getRes.status}).`);
    err.statusCode = 502;
    err.detail = errBody.slice(0, 300);
    throw err;
  }

  const data = await getRes.json();
  let books = [];
  if (data && typeof data.content === 'string') {
    try {
      const decoded = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) books = parsed;
    } catch {
      books = [];
    }
  }

  return { sha: data.sha, books };
}

async function fetchDriveScanner(scannerUrl) {
  const res = await fetch(scannerUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'thu-vien-cua-thanh',
    },
  });

  if (!res.ok) {
    const errBody = await res.text();
    const err = new Error(`Không thể gọi Google Apps Script quét Drive (HTTP ${res.status}).`);
    err.statusCode = 502;
    err.detail = errBody.slice(0, 300);
    throw err;
  }

  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const err = new Error('Google Apps Script trả về dữ liệu không phải JSON hợp lệ (hãy kiểm tra quyền truy cập Web App: Anyone).');
    err.statusCode = 502;
    err.detail = text.slice(0, 300);
    throw err;
  }

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (parsed && parsed.ok === false) {
    const err = new Error(`Google Apps Script báo lỗi: ${parsed.error || 'Không rõ nguyên nhân'}`);
    err.statusCode = 502;
    throw err;
  }

  if (parsed && Array.isArray(parsed.files)) {
    return parsed.files;
  }

  const err = new Error('Dữ liệu từ Google Apps Script thiếu danh sách files.');
  err.statusCode = 502;
  throw err;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Chỉ hỗ trợ phương thức POST.' });
  }

  const adminPass = process.env.ADMIN_PASS;
  const githubToken = process.env.GITHUB_TOKEN;
  const githubOwner = process.env.GITHUB_OWNER;
  const githubRepo = process.env.GITHUB_REPO;
  const githubBranch = process.env.GITHUB_BRANCH || 'main';
  const filePath = 'books.json';

  if (!adminPass || !githubToken || !githubOwner || !githubRepo) {
    return res.status(500).json({
      ok: false,
      error: 'Thiếu biến môi trường trên server (ADMIN_PASS, GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO).',
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Payload JSON không hợp lệ.' });
    }
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Thiếu dữ liệu gửi lên.' });
  }

  if (!safeCompare(body.password, adminPass)) {
    return res.status(401).json({ ok: false, error: 'Mật khẩu xác nhận không đúng.' });
  }

  const action = body.action === 'auto-scan' ? 'auto-scan' : 'sync';
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'thu-vien-cua-thanh',
  };

  try {
    const existing = await fetchExistingFromGithub(apiBase, githubBranch, headers);

    let finalBooks;
    let commitMessage;
    let scanStats = null;

    if (action === 'auto-scan') {
      const scannerUrl = process.env.DRIVE_SCANNER_URL;
      if (!scannerUrl) {
        return res.status(500).json({
          ok: false,
          error: 'Thiếu biến môi trường DRIVE_SCANNER_URL trên Vercel.',
        });
      }

      const scannedFiles = await fetchDriveScanner(scannerUrl);
      const mergedResult = mergeScannedWithExisting(scannedFiles, existing.books);
      finalBooks = mergedResult.books;
      scanStats = {
        added: mergedResult.added,
        removed: mergedResult.removed,
        kept: mergedResult.kept,
      };
      commitMessage = `chore(library): auto-scan Drive (${finalBooks.length} books: +${mergedResult.added}/-${mergedResult.removed})`;
    } else {
      const { books, error } = sanitizeBooks(body.books);
      if (error) {
        return res.status(400).json({ ok: false, error });
      }
      finalBooks = books;
      commitMessage = `chore(library): sync books.json (${finalBooks.length} books)`;
    }

    const contentString = JSON.stringify(finalBooks, null, 2) + '\n';
    const contentBase64 = Buffer.from(contentString, 'utf8').toString('base64');

    const putPayload = {
      message: commitMessage,
      content: contentBase64,
      branch: githubBranch,
    };

    if (existing.sha) {
      putPayload.sha = existing.sha;
    }

    const putRes = await fetch(apiBase, {
      method: 'PUT',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(putPayload),
    });

    if (!putRes.ok) {
      const errBody = await putRes.text();
      return res.status(502).json({
        ok: false,
        error: `Cập nhật books.json lên GitHub thất bại (HTTP ${putRes.status}).`,
        detail: errBody.slice(0, 300),
      });
    }

    const putData = await putRes.json();

    return res.status(200).json({
      ok: true,
      action,
      count: finalBooks.length,
      ...(scanStats || {}),
      commitSha: putData.commit && putData.commit.sha ? putData.commit.sha : null,
      books: finalBooks,
    });
  } catch (err) {
    const statusCode = err && err.statusCode ? err.statusCode : 500;
    return res.status(statusCode).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi kết nối tới GitHub/Drive API.',
      detail: err && err.detail ? err.detail : undefined,
    });
  }
};

module.exports._internals = {
  extractDriveFileId,
  normalizeDriveUrl,
  mergeScannedWithExisting,
};
