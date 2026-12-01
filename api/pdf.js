const FILE_ID_REGEX = /^[a-zA-Z0-9_-]{20,64}$/;
const MAX_CHUNK_BYTES = 2 * 1024 * 1024; // 2MB cap per response (safely below Vercel 4.5MB limit)

function buildDriveUrl(fileId, extraParams) {
  const params = new URLSearchParams({
    id: fileId,
    export: 'download',
    confirm: 't',
    ...(extraParams || {}),
  });
  return `https://drive.usercontent.google.com/download?${params.toString()}`;
}

function parseRangeHeader(rangeHeader) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const m = rangeHeader.trim().match(/^bytes=(\d+)-(\d*)$/i);
  if (!m) return null;
  const start = parseInt(m[1], 10);
  const end = m[2] ? parseInt(m[2], 10) : start + 262144 - 1;
  if (!Number.isFinite(start) || start < 0) return null;
  const clampedEnd = Math.min(
    Number.isFinite(end) && end >= start ? end : start + 262144 - 1,
    start + MAX_CHUNK_BYTES - 1
  );
  return { start, end: clampedEnd };
}

function extractConfirmParams(html) {
  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i);
  if (!uuidMatch && !confirmMatch) return null;
  const params = {};
  if (confirmMatch) params.confirm = confirmMatch[1];
  if (uuidMatch) params.uuid = uuidMatch[1];
  return params;
}

async function fetchDriveRange(fileId, rangeHeader) {
  const reqHeaders = {
    'User-Agent': 'Mozilla/5.0 (compatible; ThuVienCuaThanh/1.0)',
  };
  if (rangeHeader) {
    reqHeaders.Range = rangeHeader;
  }

  let res = await fetch(buildDriveUrl(fileId), {
    method: 'GET',
    headers: reqHeaders,
    redirect: 'follow',
  });

  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const html = await res.text();
    const extra = extractConfirmParams(html);
    if (extra) {
      res = await fetch(buildDriveUrl(fileId, extra), {
        method: 'GET',
        headers: reqHeaders,
        redirect: 'follow',
      });
    } else {
      const err = new Error(
        'Google Drive không trả về file PDF. Hãy đảm bảo thư mục đang chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem".'
      );
      err.statusCode = 403;
      throw err;
    }
  }

  return res;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ ok: false, error: 'Chỉ hỗ trợ GET và HEAD.' });
  }

  const fileId = req.query && typeof req.query.id === 'string' ? req.query.id.trim() : '';
  if (!FILE_ID_REGEX.test(fileId)) {
    return res.status(400).json({ ok: false, error: 'File ID Google Drive không hợp lệ.' });
  }

  res.setHeader('Cache-Control', 'public, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    // HEAD probe: fetch 1 byte (bytes=0-0) to discover exact total file size without transferring full PDF
    if (req.method === 'HEAD') {
      const probeRes = await fetchDriveRange(fileId, 'bytes=0-0');
      if (!probeRes.ok && probeRes.status !== 206) {
        return res.status(probeRes.status === 404 ? 404 : 502).end();
      }

      // Drain tiny 1-byte body to release socket cleanly
      await probeRes.arrayBuffer();

      const contentRange = probeRes.headers.get('content-range') || '';
      const totalMatch = contentRange.match(/\/(\d+)$/);
      const totalLength = totalMatch
        ? totalMatch[1]
        : (probeRes.headers.get('content-length') || '');

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Accept-Ranges', 'bytes');
      if (totalLength) {
        res.setHeader('Content-Length', totalLength);
      }
      return res.status(200).end();
    }

    // GET request: enforce chunked Range streaming so large PDFs (50MB-200MB+) never exceed Vercel 4.5MB limit
    const incomingRange = req.headers.range;
    const parsedRange = parseRangeHeader(incomingRange);
    const upstreamRange = parsedRange
      ? `bytes=${parsedRange.start}-${parsedRange.end}`
      : `bytes=0-${MAX_CHUNK_BYTES - 1}`;

    const upstream = await fetchDriveRange(fileId, upstreamRange);

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status === 404 ? 404 : 502).json({
        ok: false,
        error: `Google Drive phản hồi lỗi (HTTP ${upstream.status}).`,
      });
    }

    const finalCt = String(upstream.headers.get('content-type') || '').toLowerCase();
    if (finalCt.includes('text/html')) {
      return res.status(403).json({
        ok: false,
        error: 'Không có quyền tải file PDF từ Google Drive (kiểm tra quyền chia sẻ công khai).',
      });
    }

    const buf = Buffer.from(await upstream.arrayBuffer());

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Accept-Ranges', 'bytes');

    const contentRange = upstream.headers.get('content-range');
    if (upstream.status === 206 && contentRange) {
      res.setHeader('Content-Range', contentRange);
      res.setHeader('Content-Length', String(buf.length));
      return res.status(206).send(buf);
    }

    res.setHeader('Content-Length', String(buf.length));
    return res.status(200).send(buf);
  } catch (err) {
    const code = err && err.statusCode ? err.statusCode : 502;
    if (req.method === 'HEAD') {
      return res.status(code).end();
    }
    return res.status(code).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi kết nối luồng PDF từ Google Drive.',
    });
  }
};

module.exports._internals = {
  parseRangeHeader,
  extractConfirmParams,
  buildDriveUrl,
};
