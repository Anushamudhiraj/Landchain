/**
 * Module 1 - Extractor
 * Simulates the deep learning-based document extraction pipeline described in the paper.
 * In production: integrate LiLT / LayoutLM model via Python microservice or ONNX.
 *
 * Pipeline: OCR → NLP Cleaning → Candidate Generation → Scoring → Attend-Copy-Parse
 */

const Tesseract = require("tesseract.js");

/**
 * Extract structured land record fields from an image/PDF buffer.
 * Returns a normalized JSON object matching the LandRecord schema.
 */
async function extractLandDocument(imageBuffer) {
  // Step 1: OCR - extract raw text (Module 1.1 ingestion)
  const { data } = await Tesseract.recognize(imageBuffer, "eng", {
    logger: () => {}, // suppress progress logs
  });

  const rawText = data.text;

  // Step 2: NLP cleaning - tokenize, remove stop words
  const cleanedLines = cleanText(rawText);

  // Step 3: Candidate generation + field extraction via regex heuristics
  const extracted = extractFields(cleanedLines, rawText);

  return extracted;
}

/**
 * Basic NLP cleaning: lowercase, remove stop words, tokenize
 */
function cleanText(text) {
  const stopWords = new Set([
    "the", "is", "at", "which", "on", "a", "an", "and", "or", "of",
    "to", "in", "for", "with", "this", "that", "it", "be", "as",
  ]);

  return text
    .split("\n")
    .map((line) =>
      line
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 1 && !stopWords.has(w))
        .join(" ")
    )
    .filter((line) => line.trim().length > 0);
}

/**
 * Candidate generation + scoring (attend-copy-parse heuristics)
 * Extracts: landId, ownerName, area, dates, address
 */
function extractFields(cleanedLines, rawText) {
  const result = {
    landId: null,
    ownerName: null,
    ownerAddress: null,
    area: null,
    purchaseDate: null,
    assignDate: null,
    isLeased: false,
    neighboringIds: [],
    rawText,
  };

  // Land ID patterns: survey no, khasra no, plot no
  const landIdMatch = rawText.match(
    /(?:survey\s*no|khasra\s*no|plot\s*no|land\s*id)[:\s#]*([A-Z0-9\-\/]+)/i
  );
  if (landIdMatch) result.landId = landIdMatch[1].trim();

  // Owner name
  const ownerMatch = rawText.match(
    /(?:owner|name|registered\s*to)[:\s]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)+)/i
  );
  if (ownerMatch) result.ownerName = ownerMatch[1].trim();

  // Area in sq meters or acres
  const areaMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(?:sq\.?\s*m|sqm|square\s*meter|acres?)/i);
  if (areaMatch) {
    let area = parseFloat(areaMatch[1]);
    // Convert acres to sq meters if needed
    if (/acres?/i.test(areaMatch[0])) area = Math.round(area * 4046.86);
    result.area = area;
  }

  // Address
  const addressMatch = rawText.match(
    /(?:address|location|situated\s*at)[:\s]+([^\n]{10,80})/i
  );
  if (addressMatch) result.ownerAddress = addressMatch[1].trim();

  // Dates
  const datePattern = /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/g;
  const dates = [...rawText.matchAll(datePattern)].map((m) => m[1]);
  if (dates[0]) result.assignDate = dates[0];
  if (dates[1]) result.purchaseDate = dates[1];

  // Lease check
  if (/lease|leased|on\s*rent/i.test(rawText)) result.isLeased = true;

  // Neighboring land IDs
  const neighborMatch = rawText.match(
    /(?:neighboring|adjacent|boundary)[:\s]+([A-Z0-9,\s\-\/]+)/i
  );
  if (neighborMatch) {
    result.neighboringIds = neighborMatch[1]
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 1);
  }

  return result;
}

/**
 * Fallback: parse a manually submitted JSON form (when no image is provided)
 */
function extractFromForm(formData) {
  return {
    landId: formData.landId || null,
    ownerName: formData.ownerName || null,
    ownerAddress: formData.ownerAddress || null,
    area: formData.area ? parseFloat(formData.area) : null,
    purchaseDate: formData.purchaseDate || null,
    assignDate: formData.assignDate || null,
    isLeased: formData.isLeased === "true" || formData.isLeased === true,
    neighboringIds: formData.neighboringIds
      ? formData.neighboringIds.split(",").map((s) => s.trim())
      : [],
    rawText: JSON.stringify(formData),
  };
}

module.exports = { extractLandDocument, extractFromForm };
