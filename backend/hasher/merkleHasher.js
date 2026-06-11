/**
 * Module 2 - Hasher
 * Converts extracted land record JSON into MD5 hashes,
 * then builds a Merkle Hash Tree and returns the root hash.
 *
 * Based on: Section III-B of the paper
 * Pipeline: JSON fields → MD5 hashes → Merkle Tree → Root Hash
 */

const crypto = require("crypto");

/**
 * MD5 hash a single string value
 */
function md5(value) {
  return crypto.createHash("md5").update(String(value)).digest("hex");
}

/**
 * Build a Merkle tree from an array of leaf hashes.
 * Returns { root, tree } where tree is the full level-by-level structure.
 */
function buildMerkleTree(leaves) {
  if (leaves.length === 0) throw new Error("No leaves to build Merkle tree");

  // Pad to even number
  let level = [...leaves];
  if (level.length % 2 !== 0) level.push(level[level.length - 1]);

  const tree = [level];

  while (level.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      const combined = level[i] + level[i + 1];
      nextLevel.push(md5(combined));
    }
    if (nextLevel.length % 2 !== 0 && nextLevel.length > 1) {
      nextLevel.push(nextLevel[nextLevel.length - 1]);
    }
    tree.push(nextLevel);
    level = nextLevel;
  }

  return {
    root: level[0],
    tree,
    leaves: tree[0],
  };
}

/**
 * Hash all fields of the extracted land record and build the Merkle tree.
 * Returns { merkleRoot, fieldHashes, tree }
 */
function hashLandRecord(extractedData) {
  // Select fields to hash (matching paper's schema attributes)
  const fields = {
    landId: extractedData.landId || "",
    ownerName: extractedData.ownerName || "",
    ownerAddress: extractedData.ownerAddress || "",
    area: extractedData.area || 0,
    purchaseDate: extractedData.purchaseDate || "",
    assignDate: extractedData.assignDate || "",
    isLeased: extractedData.isLeased ? "true" : "false",
    neighboringIds: (extractedData.neighboringIds || []).join(","),
  };

  // MD5 hash each field
  const fieldHashes = {};
  const leaves = [];

  for (const [key, value] of Object.entries(fields)) {
    const hash = md5(value);
    fieldHashes[key] = hash;
    leaves.push(hash);
  }

  // Build Merkle tree
  const { root, tree } = buildMerkleTree(leaves);

  return {
    merkleRoot: root,
    fieldHashes,
    tree,
    fields, // original field values for reference
  };
}

/**
 * Verify a single field against the stored Merkle root.
 * Simple proof: re-hash all fields and compare root.
 */
function verifyMerkleRoot(extractedData, storedRoot) {
  const { merkleRoot } = hashLandRecord(extractedData);
  return merkleRoot === storedRoot;
}

module.exports = { hashLandRecord, buildMerkleTree, verifyMerkleRoot, md5 };
