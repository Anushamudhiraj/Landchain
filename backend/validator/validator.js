/**
 * Module 3 - Validator and Adder
 * Two-phase process:
 *   Phase 1: Validate hashed data against predefined schema rules
 *   Phase 2: Find neighboring land divisions, then add to blockchain via smart contract
 *
 * Based on: Section III-C of the paper
 */

const { ethers } = require("ethers");
const { verifyMerkleRoot } = require("../hasher/merkleHasher");
const contractData = require("../contract-address.json");
const abi = require("../abi/LandRegistry.json");

// Required fields schema
const REQUIRED_FIELDS = ["landId", "ownerName", "ownerAddress", "area"];

/**
 * Phase 1: Validate extracted + hashed data
 * Returns { valid: bool, errors: string[] }
 */
function validateRecord(extractedData, merkleRoot) {
  const errors = [];

  // Check required fields
  for (const field of REQUIRED_FIELDS) {
    if (!extractedData[field]) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // Area must be positive
  if (extractedData.area && extractedData.area <= 0) {
    errors.push("Area must be a positive number");
  }

  // Verify Merkle root integrity
  if (merkleRoot) {
    const isValid = verifyMerkleRoot(extractedData, merkleRoot);
    if (!isValid) {
      errors.push("Merkle root verification failed - data may be tampered");
    }
  }

  // Date logic: assignDate cannot be after purchaseDate
  if (extractedData.assignDate && extractedData.purchaseDate) {
    const assign = new Date(extractedData.assignDate);
    const purchase = new Date(extractedData.purchaseDate);
    if (!isNaN(assign) && !isNaN(purchase) && assign > purchase) {
      errors.push("Assign date cannot be after purchase date");
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Phase 2: Find neighboring land IDs from existing blockchain records
 * If none found, assigns a random placeholder (as per paper)
 */
async function resolveNeighboringIds(landId, providedNeighbors, contract) {
  if (providedNeighbors && providedNeighbors.length > 0) {
    return providedNeighbors;
  }

  // Try to find neighbors from on-chain data
  try {
    const allIds = await contract.getAllLandIds();
    // Simple heuristic: lands registered close in time may be neighbors
    // In production: use GPS coordinates or government sector mapping
    const neighbors = allIds
      .filter((id) => id !== landId)
      .slice(0, 4); // take up to 4 neighbors

    if (neighbors.length > 0) return neighbors;
  } catch (_) {}

  // Fallback: assign random address key (as described in paper)
  return [`NEIGHBOR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`];
}

/**
 * Full validation + blockchain addition pipeline
 */
async function validateAndAdd(extractedData, merkleRoot, ipfsHash, signerPrivateKey) {
  // Phase 1: Validate
  const { valid, errors } = validateRecord(extractedData, merkleRoot);
  if (!valid) {
    return { success: false, errors };
  }

  // Connect to Ethereum
  const provider = new ethers.JsonRpcProvider(
    process.env.SEPOLIA_RPC_URL || "http://127.0.0.1:8545"
  );
  const signer = new ethers.Wallet(signerPrivateKey, provider);
  const contract = new ethers.Contract(contractData.contractAddress, abi, signer);

  // Phase 2: Resolve neighbors
  const neighboringIds = await resolveNeighboringIds(
    extractedData.landId,
    extractedData.neighboringIds,
    contract
  );

  // Add to blockchain
  try {
    const tx = await contract.registerLand(
      extractedData.landId,
      extractedData.ownerName,
      extractedData.ownerAddress,
      Math.round(extractedData.area),
      ipfsHash,
      merkleRoot,
      neighboringIds
    );

    const receipt = await tx.wait();

    return {
      success: true,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      landId: extractedData.landId,
      neighboringIds,
    };
  } catch (err) {
    return { success: false, errors: [`Blockchain error: ${err.message}`] };
  }
}

module.exports = { validateRecord, validateAndAdd, resolveNeighboringIds };
