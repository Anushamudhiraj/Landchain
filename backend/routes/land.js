const express = require("express");
const multer = require("multer");
const { ethers } = require("ethers");
const { processThroughFogNode, fogNodeStatus } = require("../fog/fogNode");
const { getFromIPFS } = require("../ipfs/pinata");
const contractData = require("../contract-address.json");
const abi = require("../abi/LandRegistry.json");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function getContract(signerOrProvider) {
  return new ethers.Contract(contractData.contractAddress, abi, signerOrProvider);
}

function getProvider() {
  return new ethers.JsonRpcProvider(
    process.env.SEPOLIA_RPC_URL || "http://127.0.0.1:8545"
  );
}

// ─── STATIC routes FIRST (before any /:param routes) ────────────────────────

// GET /api/land/status
router.get("/status", (req, res) => {
  res.json(fogNodeStatus());
});

// GET /api/land/
router.get("/", async (req, res) => {
  try {
    const contract = getContract(getProvider());
    const ids = await contract.getAllLandIds();
    const total = await contract.getTotalLands();
    res.json({ total: total.toString(), landIds: ids });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/land/stats  — dashboard summary cards
router.get("/stats", async (req, res) => {
  try {
    const contract = getContract(getProvider());
    const ids = await contract.getAllLandIds();

    let verified = 0;
    let pending = 0;
    const ownerSet = new Set();

    // Fetch all records in parallel
    const records = await Promise.all(ids.map((id) => contract.getLandRecord(id)));

    for (const r of records) {
      if (r.verified) verified++;
      else pending++;
      if (r.ownerAddress) ownerSet.add(r.ownerAddress.toLowerCase());
    }

    res.json({
      total: ids.length,
      verified,
      pending,
      users: ownerSet.size,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/land/register
router.post("/register", upload.single("document"), async (req, res) => {
  try {
    const privateKey = req.headers["x-private-key"] || process.env.PRIVATE_KEY;
    if (!privateKey) {
      return res.status(400).json({ error: "Signer private key required (x-private-key header)" });
    }

    const documentBuffer = req.file ? req.file.buffer : null;
    const formData = req.body || null;

    const result = await processThroughFogNode(documentBuffer, formData, privateKey);

    if (result.error && result.stage !== "complete") {
      return res.status(400).json({ success: false, ...result });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PARAM sub-routes BEFORE plain /:landId ──────────────────────────────────

// GET /api/land/:landId/document
router.get("/:landId/document", async (req, res) => {
  try {
    const contract = getContract(getProvider());
    const record = await contract.getLandRecord(req.params.landId);

    if (!record.ipfsHash) {
      return res.status(404).json({ error: "No IPFS document found" });
    }

    const data = await getFromIPFS(record.ipfsHash);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/land/:landId/history
router.get("/:landId/history", async (req, res) => {
  try {
    const contract = getContract(getProvider());
    const history = await contract.getTransferHistory(req.params.landId);

    res.json(
      history.map((h) => ({
        landId: h.landId,
        from: h.from,
        to: h.to,
        timestamp: new Date(Number(h.timestamp) * 1000).toISOString(),
        txNote: h.txNote,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/land/:landId/transfer
router.post("/:landId/transfer", async (req, res) => {
  try {
    const { newOwnerWallet, newOwnerName, newOwnerAddress, txNote } = req.body;
    const privateKey = req.headers["x-private-key"] || process.env.PRIVATE_KEY;

    if (!privateKey || !newOwnerWallet || !newOwnerName || !newOwnerAddress) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const provider = getProvider();
    const signer = new ethers.Wallet(privateKey, provider);
    const contract = getContract(signer);

    const tx = await contract.transferLand(
      req.params.landId,
      newOwnerWallet,
      newOwnerName,
      newOwnerAddress,
      txNote || ""
    );
    const receipt = await tx.wait();

    res.json({ success: true, txHash: receipt.hash, blockNumber: receipt.blockNumber });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/land/:landId/verify
router.post("/:landId/verify", async (req, res) => {
  try {
    const privateKey = req.headers["x-private-key"] || process.env.PRIVATE_KEY;
    if (!privateKey) return res.status(400).json({ error: "Private key required" });

    const provider = getProvider();
    const signer = new ethers.Wallet(privateKey, provider);
    const contract = getContract(signer);

    const tx = await contract.verifyLand(req.params.landId);
    const receipt = await tx.wait();

    res.json({ success: true, txHash: receipt.hash });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Plain /:landId LAST ──────────────────────────────────────────────────────

// GET /api/land/:landId
router.get("/:landId", async (req, res) => {
  try {
    const contract = getContract(getProvider());
    const record = await contract.getLandRecord(req.params.landId);

    if (!record.landId) {
      return res.status(404).json({ error: "Land record not found" });
    }

    res.json({
      landId: record.landId,
      ownerName: record.ownerName,
      ownerAddress: record.ownerAddress,
      area: record.area.toString(),
      ipfsHash: record.ipfsHash,
      merkleRoot: record.merkleRoot,
      isLeased: record.isLeased,
      leasedTo: record.leasedTo,
      timestamp: new Date(Number(record.timestamp) * 1000).toISOString(),
      verified: record.verified,
      neighboringIds: record.neighboringIds,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
