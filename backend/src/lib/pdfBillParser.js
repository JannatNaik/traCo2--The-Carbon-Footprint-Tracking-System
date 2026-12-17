const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

function extractPdfTextOperators(rawText) {
  const chunks = [];
  // Match parenthesized PDF literal strings: (text)
  const litRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
  let m;
  while ((m = litRe.exec(rawText)) !== null) {
    const cleaned = m[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
    if (cleaned.trim()) chunks.push(cleaned);
  }
  return chunks.join(' ');
}

/**
 * Pure-Node PDF electricity bill text extractor (serverless/Vercel safe, zero Python dependency).
 * Decompresses FlateDecode streams with zlib and extracts PDF text operators + raw text.
 */
function extractTextFromPdfBuffer(buffer) {
  const raw = buffer.toString('latin1');
  const extractedParts = [];

  // 1. Scan raw uncompressed text
  extractedParts.push(extractPdfTextOperators(raw));
  extractedParts.push(raw);

  // 2. Decompress FlateDecode streams
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRe.exec(raw)) !== null) {
    const streamBytes = Buffer.from(match[1], 'latin1');
    for (const inflate of [zlib.inflateSync, zlib.inflateRawSync]) {
      try {
        const inflated = inflate(streamBytes).toString('latin1');
        extractedParts.push(extractPdfTextOperators(inflated));
        extractedParts.push(inflated);
        break;
      } catch (_) {
        // Not a flate stream or mismatched header
      }
    }
  }

  return extractedParts.join('\n');
}

function extractElectricityUnitsFromText(text) {
  const match = String(text || '').match(/Units?\s*Consumed[:\s]+(\d+(?:\.\d+)?)/i);
  if (match) return parseFloat(match[1]);
  return null;
}

function runPythonPdfParser(filePath) {
  return new Promise((resolve, reject) => {
    const scriptDir = process.env.PYTHON_SCRIPT_DIR || path.join(__dirname, '../../../');
    const scriptPath = path.resolve(scriptDir, 'pdf_parser.py');
    const pythonBin = process.env.PYTHON_BIN || 'python';

    const py = spawn(pythonBin, [scriptPath, filePath]);
    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (data) => { stdout += data.toString(); });
    py.stderr.on('data', (data) => { stderr += data.toString(); });
    py.on('error', (err) => reject(err));

    py.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`pdf_parser.py exited with code ${code}: ${stderr}`));
      }
      try {
        const result = JSON.parse(stdout);
        if (result.error) return reject(new Error(result.error));
        resolve({
          electricity_units: result.electricity_units,
          calculated_consumption: result.calculated_consumption,
        });
      } catch (e) {
        reject(new Error(`Failed to parse pdf_parser.py output: ${stdout}`));
      }
    });
  });
}

/**
 * Parses an electricity bill PDF from a Buffer or local file path.
 * Uses pure-Node extraction by default on serverless/Vercel, or Python pdf_parser.py when configured,
 * with automatic cleanup of any temporary files.
 */
async function parsePdfBill(input) {
  const isBuffer = Buffer.isBuffer(input);
  const buffer = isBuffer ? input : fs.readFileSync(input);

  const preferPython = process.env.PDF_PARSER_MODE === 'python' && !process.env.VERCEL;
  if (preferPython) {
    let tempPath = null;
    try {
      const targetPath = isBuffer
        ? (tempPath = path.join(os.tmpdir(), `bill_${Date.now()}_${Math.random().toString(36).slice(2)}.pdf`))
        : input;
      if (tempPath) fs.writeFileSync(tempPath, buffer);
      return await runPythonPdfParser(targetPath);
    } catch (_) {
      // Fall back to pure-Node parser if Python/PyPDF2 is unavailable
    } finally {
      if (tempPath && fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch (_) {}
      }
    }
  }

  const text = extractTextFromPdfBuffer(buffer);
  const units = extractElectricityUnitsFromText(text);
  if (units === null || !Number.isFinite(units)) {
    throw new Error('Electricity units not found in the bill.');
  }
  return {
    electricity_units: units,
    calculated_consumption: parseFloat((units * 0.92).toFixed(4)),
  };
}

module.exports = { parsePdfBill, extractTextFromPdfBuffer, extractElectricityUnitsFromText };
