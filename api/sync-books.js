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

    const normalizedUrl = normalizeDriveUrl(item.embedUrl || '');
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

  const { books, error } = sanitizeBooks(body.books);
  if (error) {
    return res.status(400).json({ ok: false, error });
  }

  const apiBase = `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/contents/${filePath}`;
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'thu-vien-cua-thanh',
  };

  try {
    let existingSha = undefined;

    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(githubBranch)}`, {
      method: 'GET',
      headers,
    });

    if (getRes.ok) {
      const existingData = await getRes.json();
      existingSha = existingData.sha;
    } else if (getRes.status !== 404) {
      const errBody = await getRes.text();
      return res.status(502).json({
        ok: false,
        error: `Không thể đọc trạng thái books.json trên GitHub (HTTP ${getRes.status}).`,
        detail: errBody.slice(0, 300),
      });
    }

    const contentString = JSON.stringify(books, null, 2) + '\n';
    const contentBase64 = Buffer.from(contentString, 'utf8').toString('base64');

    const putPayload = {
      message: `chore(library): sync books.json (${books.length} books)`,
      content: contentBase64,
      branch: githubBranch,
    };

    if (existingSha) {
      putPayload.sha = existingSha;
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
      count: books.length,
      commitSha: putData.commit && putData.commit.sha ? putData.commit.sha : null,
      books,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: 'Lỗi kết nối tới GitHub API.',
      detail: err && err.message ? err.message : String(err),
    });
  }
};
