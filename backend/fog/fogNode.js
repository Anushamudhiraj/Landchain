/**
 * Fog Node - Ground-level verification layer
 * Each fog node represents a local device associated with a land region.
 * It performs local pre-verification before data reaches the main blockchain.
 *
 * Based on: Section I & III of the paper
 * "Each land will have an associated device as part of the block network
 *  that will carry out the verification process, thereby distributing
 *  the control and workload over two tiers."
 */

const { extractLandDocument, extractFromForm } = require("../extractor/layoutExtractor");
const { hashLandRecord } = require("../hasher/merkleHasher");
const { uploadFileToIPFS, uploadJSONToIPFS } = require("../ipfs/pinata");
const { validateAndAdd } = require("../validator/validator");

/**
 * Full fog node pipeline:
 * Input  → Extract → Hash → Upload IPFS → Validate → Add to Blockchain
 *
 * @param {Buffer|null} documentBuffer - scanned document image (optional)
 * @param {Object|null} formData       - manual form input (fallback)
 * @param {string} signerPrivateKey    - wallet private key for tx signing
 */
async function processThroughFogNode(documentBuffer, formData, signerPrivateKey) {
  const result = {
    stage: "init",
    extractedData: null,
    merkleRoot: null,
    ipfsHash: null,
    blockchain: null,
    error: null,
  };

  try {
    // --- Stage 1: Extract (Module 1) ---
    result.stage = "extraction";
    let extractedData;

    if (documentBuffer) {
      extractedData = await extractLandDocument(documentBuffer);
    } else if (formData) {
      extractedData = extractFromForm(formData);
    } else {
      throw new Error("No document or form data provided");
    }

    result.extractedData = extractedData;

    // --- Stage 2: Hash (Module 2) ---
    result.stage = "hashing";
    const { merkleRoot, fieldHashes } = hashLandRecord(extractedData);
    result.merkleRoot = merkleRoot;

    // --- Stage 3: Upload to IPFS via Pinata ---
    result.stage = "ipfs_upload";
    const ipfsPayload = {
      ...extractedData,
      merkleRoot,
      fieldHashes,
      processedAt: new Date().toISOString(),
      fogNodeId: process.env.FOG_NODE_ID || "FOG-NODE-001",
    };

    let ipfsHash;
    if (process.env.PINATA_API_KEY && process.env.PINATA_SECRET_KEY) {
      ipfsHash = await uploadJSONToIPFS(ipfsPayload, `land-${extractedData.landId}`);
      // Also upload raw document if provided
      if (documentBuffer) {
        await uploadFileToIPFS(documentBuffer, `doc-${extractedData.landId}.png`);
      }
    } else {
      // No Pinata keys — store a local placeholder hash so the rest of the pipeline works
      const crypto = require("crypto");
      ipfsHash = "LOCAL-" + crypto.createHash("sha256")
        .update(JSON.stringify(ipfsPayload))
        .digest("hex")
        .substring(0, 32);
      console.warn("PINATA keys not set — using local hash placeholder:", ipfsHash);
    }
    result.ipfsHash = ipfsHash;

    // --- Stage 4: Validate + Add to Blockchain (Module 3) ---
    result.stage = "blockchain";
    const blockchainResult = await validateAndAdd(
      extractedData,
      merkleRoot,
      ipfsHash,
      signerPrivateKey
    );

    result.blockchain = blockchainResult;

    if (!blockchainResult.success) {
      result.error = blockchainResult.errors.join("; ");
    }

    result.stage = "complete";
  } catch (err) {
    result.error = `[${result.stage}] ${err.message}`;
  }

  return result;
}

/**
 * Fog node health check - returns node info
 */
function fogNodeStatus() {
  return {
    nodeId: process.env.FOG_NODE_ID || "FOG-NODE-001",
    region: process.env.FOG_NODE_REGION || "DEFAULT",
    status: "active",
    timestamp: new Date().toISOString(),
  };
}

module.exports = { processThroughFogNode, fogNodeStatus };
