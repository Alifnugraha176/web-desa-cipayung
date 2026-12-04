import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;
const ROOT_DIR = path.resolve(process.cwd());
const PHP_PROJECT_DIR = path.resolve(ROOT_DIR, 'kelurahan-cipayung');

function walkDirectory(dir: string, baseDir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walkDirectory(fullPath, baseDir));
    } else {
      const rel = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      results.push(rel);
    }
  }
  return results.sort();
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Sistem Informasi Kelurahan Cipayung' });
});

app.get('/api/xampp-files', (_req, res) => {
  const files = walkDirectory(PHP_PROJECT_DIR, PHP_PROJECT_DIR);
  res.json({ root: 'kelurahan-cipayung', count: files.length, files });
});

app.get('/api/xampp-file', (req, res) => {
  const relPath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!relPath) {
    res.status(400).json({ error: 'Parameter path wajib diisi.' });
    return;
  }
  const resolved = path.resolve(PHP_PROJECT_DIR, relPath);
  if (!resolved.startsWith(PHP_PROJECT_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File tidak ditemukan.' });
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  if (['.jpg', '.jpeg', '.png'].includes(ext)) {
    res.json({ path: relPath, binary: true, content: '[Berkas gambar biner: ' + relPath + ']' });
    return;
  }
  const content = fs.readFileSync(resolved, 'utf-8');
  res.json({ path: relPath, binary: false, content });
});

app.get('/api/download-xampp', async (_req, res) => {
  try {
    const zip = new JSZip();
    const rootFolder = zip.folder('kelurahan-cipayung');
    if (!rootFolder) {
      res.status(500).json({ error: 'Gagal menyiapkan arsip ZIP.' });
      return;
    }

    const files = walkDirectory(PHP_PROJECT_DIR, PHP_PROJECT_DIR);
    for (const rel of files) {
      const fullPath = path.resolve(PHP_PROJECT_DIR, rel);
      if (!fullPath.startsWith(PHP_PROJECT_DIR + path.sep)) continue;
      const data = fs.readFileSync(fullPath);
      rootFolder.file(rel, data);
    }

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="kelurahan-cipayung-xampp.zip"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat arsip XAMPP.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
