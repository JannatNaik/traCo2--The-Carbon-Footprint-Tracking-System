const express = require('express');
const db = require('../db');
const { verifyToken } = require('../middleware/auth');
const { isDateBetween } = require('../lib/dateUtils');
const { computeAnalyticsSuite } = require('../lib/advancedAnalytics');
const { explainMonthlyReport } = require('../lib/sustainabilityAssistant');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');

const router = express.Router();

const ALL_CATEGORIES = [
  'electricity', 'transport', 'food', 'waste', 'water',
  'fuel', 'vehicle', 'manufacturing', 'purchased_goods', 'renewable_electricity',
];

const { getDateRange: getValidatedDateRange } = require('./dashboard');

function getDateRange(period, start, end) {
  const mapped = period === 'daily' ? 'today'
    : period === 'weekly' ? 'week'
      : period === 'yearly' ? 'year'
        : period === 'custom' ? 'custom'
          : 'month';
  return getValidatedDateRange(mapped, start, end);
}

async function fetchReportData(userId, startDate, endDate) {
  const uid = db.normalizeId(userId);
  const allUserRecords = await db.findMany('emission_records', 'user_id', uid);
  const records = allUserRecords
    .filter((r) => isDateBetween(r.recorded_at, startDate, endDate))
    .sort((a, b) => String(b.recorded_at || '').localeCompare(String(a.recorded_at || '')));

  const byCategory = {};
  const bySource = { manual: 0, hardware: 0, iot: 0 };
  let totalCo2e = 0;

  for (const r of records) {
    byCategory[r.category] = (byCategory[r.category] || 0) + Number(r.co2e_kg || 0);
    bySource[r.source] = (bySource[r.source] || 0) + Number(r.co2e_kg || 0);
    totalCo2e += Number(r.co2e_kg || 0);
  }

  const categoryDetail = {};
  for (const c of ALL_CATEGORIES) {
    const rows = records.filter((r) => r.category === c);
    categoryDetail[c] = {
      co2e_kg: parseFloat(rows.reduce((s, r) => s + Number(r.co2e_kg || 0), 0).toFixed(2)),
      raw_value: parseFloat(rows.reduce((s, r) => s + Number(r.value || 0), 0).toFixed(2)),
      unit: rows.length > 0 ? rows[0].unit : null,
      count: rows.length,
      has_data: rows.length > 0,
    };
  }

  Object.keys(bySource).forEach((k) => { bySource[k] = parseFloat(bySource[k].toFixed(2)); });

  return {
    period: null,
    start: startDate,
    end: endDate,
    total_co2e: parseFloat(totalCo2e.toFixed(2)),
    by_category: categoryDetail,
    by_source: bySource,
    records,
  };
}

// GET /api/reports/analytics-suite — Module 12 comprehensive analytics
router.get('/analytics-suite', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly' } = req.query;
    const suite = await computeAnalyticsSuite(req.user.id, period, db);
    res.json(suite);
  } catch (err) {
    console.error('Analytics suite error:', err);
    res.status(500).json({ error: 'Failed to load analytics suite' });
  }
});

// POST /api/reports/ai-summary — AI-generated report summary
router.post('/ai-summary', verifyToken, async (req, res) => {
  try {
    const { month } = req.body || {};
    const result = await explainMonthlyReport(req.user.id, month, db);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate AI report summary' });
  }
});

// GET /api/reports
router.get('/', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly', start, end } = req.query;
    const { start: startDate, end: endDate } = getDateRange(period, start, end);
    const data = await fetchReportData(req.user.id, startDate, endDate);
    data.period = period;
    res.json(data);
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch report' });
  }
});

function csvSafeCell(val) {
  const str = String(val ?? '');
  // Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// GET /api/reports/export/csv
router.get('/export/csv', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly', start, end } = req.query;
    const { start: startDate, end: endDate } = getDateRange(period, start, end);
    const { records } = await fetchReportData(req.user.id, startDate, endDate);

    const headers = 'date,category,source,value,unit,co2e_kg,scope,notes\n';
    const rows = records.map((r) =>
      [
        r.recorded_at,
        r.category,
        r.source,
        r.value,
        r.unit,
        r.co2e_kg,
        r.scope || '',
        r.notes || '',
      ].map(csvSafeCell).join(',')
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=traco2_report_${startDate}_${endDate}.csv`);
    res.send(headers + rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export CSV' });
  }
});

// GET /api/reports/export/excel
router.get('/export/excel', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly', start, end } = req.query;
    const { start: startDate, end: endDate } = getDateRange(period, start, end);
    const data = await fetchReportData(req.user.id, startDate, endDate);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'traCO2';
    workbook.title = 'Carbon Emissions Report';
    workbook.created = new Date();

    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 30 },
      { header: 'Value', key: 'value', width: 20 },
      { header: 'Unit', key: 'unit', width: 15 },
    ];
    summarySheet.addRow(['Total CO₂e', data.total_co2e, 'kg CO₂e']);
    summarySheet.addRow(['Period Start', data.start, '']);
    summarySheet.addRow(['Period End', data.end, '']);
    summarySheet.addRow(['', '', '']);
    summarySheet.addRow(['Category', 'CO₂e (kg)', 'Raw Value', 'Unit', 'Has Data']);
    for (const cat of ALL_CATEGORIES) {
      const d = data.by_category[cat];
      summarySheet.addRow([cat, d.co2e_kg, d.raw_value, d.unit, d.has_data ? 'Yes' : 'No']);
    }

    const recordsSheet = workbook.addWorksheet('Records');
    recordsSheet.columns = [
      { header: 'Date', key: 'date', width: 20 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Source', key: 'source', width: 15 },
      { header: 'Value', key: 'value', width: 15 },
      { header: 'Unit', key: 'unit', width: 15 },
      { header: 'CO₂e (kg)', key: 'co2e_kg', width: 15 },
      { header: 'Scope', key: 'scope', width: 10 },
      { header: 'Notes', key: 'notes', width: 40 },
    ];
    for (const r of data.records) {
      recordsSheet.addRow({
        date: r.recorded_at,
        category: r.category,
        source: r.source,
        value: r.value,
        unit: r.unit,
        co2e_kg: r.co2e_kg,
        scope: r.scope || '',
        notes: r.notes || '',
      });
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=traco2_report_${startDate}_${endDate}.xlsx`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: 'Failed to export Excel' });
  }
});

// GET /api/reports/export/pdf
router.get('/export/pdf', verifyToken, async (req, res) => {
  try {
    const { period = 'monthly', start, end } = req.query;
    const { start: startDate, end: endDate } = getDateRange(period, start, end);
    const data = await fetchReportData(req.user.id, startDate, endDate);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=traco2_report_${startDate}_${endDate}.pdf`);
    doc.pipe(res);

    doc.fontSize(20).fillColor('#166534').text('traCO2 — Carbon Emissions Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).fillColor('#333').text(`Period: ${data.start} to ${data.end}`, { align: 'center' });
    doc.text(`Total CO₂e: ${data.total_co2e} kg`, { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(14).fillColor('#166534').text('Summary by Category', { underline: true });
    doc.moveDown(0.5);
    const tableTop = doc.y;
    doc.fontSize(10).fillColor('#000');
    const headers = ['Category', 'CO₂e (kg)', 'Raw Value', 'Unit', 'Data Status'];
    const xStart = 50;
    const colWidths = [120, 80, 80, 70, 90];

    let x = xStart;
    headers.forEach((h, i) => { doc.text(h, x, tableTop, { width: colWidths[i] }); x += colWidths[i]; });
    doc.moveDown();

    let rowY = tableTop + 20;
    for (const cat of ALL_CATEGORIES) {
      const d = data.by_category[cat];
      const status = d.has_data ? (d.co2e_kg === 0 ? 'Zero' : 'Recorded') : 'Missing';
      x = xStart;
      doc.text(cat, x, rowY, { width: colWidths[0] });
      doc.text(String(d.co2e_kg), x + colWidths[0], rowY, { width: colWidths[1] });
      doc.text(String(d.raw_value), x + colWidths[0] + colWidths[1], rowY, { width: colWidths[2] });
      doc.text(String(d.unit || '-'), x + colWidths[0] + colWidths[1] + colWidths[2], rowY, { width: colWidths[3] });
      doc.text(status, x + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3], rowY, { width: colWidths[4] });
      rowY += 18;
    }

    doc.moveDown(2);
    doc.fontSize(12).fillColor('#166534').text('Recent Records', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(9);
    const recHeaders = ['Date', 'Category', 'Source', 'Value', 'Unit', 'CO₂e (kg)', 'Scope'];
    const recColWidths = [70, 70, 60, 50, 45, 60, 50];
    let recX = xStart;
    recHeaders.forEach((h, i) => { doc.text(h, recX, rowY, { width: recColWidths[i] }); recX += recColWidths[i]; });
    rowY += 16;

    const recent = data.records.slice(0, 30);
    for (const r of recent) {
      recX = xStart;
      const vals = [r.recorded_at.slice(0, 10), r.category, r.source, String(r.value), r.unit, String(r.co2e_kg), r.scope || '-'];
      vals.forEach((v, i) => { doc.text(v, recX, rowY, { width: recColWidths[i], ellipsis: true }); recX += recColWidths[i]; });
      rowY += 14;
      if (rowY > 750) { doc.addPage(); rowY = 50; }
    }

    doc.end();
  } catch (err) {
    res.status(500).json({ error: 'Failed to export PDF' });
  }
});

module.exports = router;
