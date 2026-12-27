import { gunzipSync, unzipSync } from 'fflate';

export interface RawRepoFile {
  path: string;
  data: Uint8Array;
}

export interface ExtractLimits {
  maxFiles?: number;
  maxTotalBytes?: number;
  maxSingleFileBytes?: number;
}

const DEFAULT_MAX_FILES = 2500;
const DEFAULT_MAX_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB uncompressed text budget
const DEFAULT_MAX_SINGLE_FILE_BYTES = 512 * 1024; // 512 KB per file

export function sanitizeArchivePath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\.\/+/, '');
  if (!normalized || normalized.startsWith('/') || normalized.includes('\0')) {
    return null;
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (part === '..' || part === '.') return null;
  }
  return parts.join('/');
}

function stripCommonTopFolder(files: RawRepoFile[]): RawRepoFile[] {
  if (files.length === 0) return files;
  const firstSegments = new Set<string>();
  for (const f of files) {
    const slash = f.path.indexOf('/');
    if (slash === -1) return files;
    firstSegments.add(f.path.slice(0, slash));
    if (firstSegments.size > 1) return files;
  }
  const prefix = `${Array.from(firstSegments)[0]}/`;
  return files
    .map((f) => ({ path: f.path.slice(prefix.length), data: f.data }))
    .filter((f) => f.path.length > 0);
}

function readNullTerminatedAscii(buf: Uint8Array, offset: number, length: number): string {
  let end = offset;
  const max = Math.min(buf.length, offset + length);
  while (end < max && buf[end] !== 0) {
    end++;
  }
  let out = '';
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(buf[i]);
  }
  return out;
}

function parseOctal(str: string): number {
  const cleaned = str.trim().replace(/\0/g, '');
  if (!cleaned) return 0;
  const val = parseInt(cleaned, 8);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

export function extractTarBytes(
  tarBytes: Uint8Array,
  limits: ExtractLimits = {}
): RawRepoFile[] {
  const maxFiles = limits.maxFiles ?? DEFAULT_MAX_FILES;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const maxSingle = limits.maxSingleFileBytes ?? DEFAULT_MAX_SINGLE_FILE_BYTES;

  const files: RawRepoFile[] = [];
  let totalBytes = 0;
  let offset = 0;

  while (offset + 512 <= tarBytes.length) {
    // Check for empty end-of-archive block
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (tarBytes[offset + i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const name = readNullTerminatedAscii(tarBytes, offset, 100);
    const sizeStr = readNullTerminatedAscii(tarBytes, offset + 124, 12);
    const typeFlag = String.fromCharCode(tarBytes[offset + 156]);
    const prefix = readNullTerminatedAscii(tarBytes, offset + 345, 155);
    const size = parseOctal(sizeStr);
    const dataOffset = offset + 512;
    const paddedSize = Math.ceil(size / 512) * 512;

    if (dataOffset + size > tarBytes.length) {
      break;
    }

    // Only keep regular files ('0' or '\0'), skip symlinks/devices/dirs
    if (typeFlag === '0' || typeFlag === '\0') {
      const fullPath = prefix ? `${prefix}/${name}` : name;
      const safePath = sanitizeArchivePath(fullPath);
      if (safePath && size <= maxSingle && totalBytes + size <= maxTotalBytes && files.length < maxFiles) {
        files.push({
          path: safePath,
          data: tarBytes.slice(dataOffset, dataOffset + size),
        });
        totalBytes += size;
      }
    }

    offset = dataOffset + paddedSize;
  }

  return stripCommonTopFolder(files);
}

export function extractTarGzBuffer(
  gzipped: Uint8Array,
  limits: ExtractLimits = {}
): RawRepoFile[] {
  const tarBytes = gunzipSync(gzipped);
  return extractTarBytes(tarBytes, limits);
}

export function extractZipBuffer(
  zipBytes: Uint8Array,
  limits: ExtractLimits = {}
): RawRepoFile[] {
  const maxFiles = limits.maxFiles ?? DEFAULT_MAX_FILES;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const maxSingle = limits.maxSingleFileBytes ?? DEFAULT_MAX_SINGLE_FILE_BYTES;

  const entries = unzipSync(zipBytes, {
    filter(file) {
      if (file.name.endsWith('/')) return false;
      if (file.originalSize > maxSingle) return false;
      return sanitizeArchivePath(file.name) !== null;
    },
  });

  const files: RawRepoFile[] = [];
  let totalBytes = 0;

  for (const [rawName, data] of Object.entries(entries)) {
    if (files.length >= maxFiles) break;
    const safePath = sanitizeArchivePath(rawName);
    if (!safePath) continue;
    if (data.byteLength > maxSingle) continue;
    if (totalBytes + data.byteLength > maxTotalBytes) break;
    files.push({ path: safePath, data });
    totalBytes += data.byteLength;
  }

  return stripCommonTopFolder(files);
}
