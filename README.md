# LandChain — Multi-Tier Blockchain Land Registry

Based on: *"Multi-Tier Blockchain-Based Land Registry Using Fog Computing"* (IEEE Access, 2025)

## Architecture

```
Document/Form Input
       ↓
[Fog Node - Ground Layer]
       ↓
  Module 1: Extractor (OCR + NLP → structured JSON)
       ↓
  Module 2: Hasher (MD5 fields → Merkle Hash Tree → Root Hash)
       ↓
  Module 3: Validator + Adder (schema checks → IPFS upload → Ethereum)
       ↓
[Ethereum Blockchain + IPFS via Pinata]
```

## Project Structure

```
landchain/
├── smart-contract/
│   ├── contracts/LandRegistry.sol   # Solidity smart contract
│   ├── scripts/deploy.js
│   └── hardhat.config.js
├── backend/
│   ├── server.js                    # Express API
│   ├── fog/fogNode.js               # Fog node pipeline orchestrator
│   ├── extractor/layoutExtractor.js # Module 1 - OCR + field extraction
│   ├── hasher/merkleHasher.js       # Module 2 - Merkle tree hashing
│   ├── validator/validator.js       # Module 3 - Validate + add to chain
│   ├── ipfs/pinata.js               # IPFS via Pinata gateway
│   ├── routes/land.js               # REST API routes
│   └── abi/LandRegistry.json        # Contract ABI
└── frontend/
    ├── index.html
    ├── app.js
    └── style.css
```

## Setup & Run

### 1. Smart Contract

```bash
cd landchain/smart-contract
npm install
# Start local Hardhat node
npx hardhat node
# Deploy (in another terminal)
npm run deploy:local
```

### 2. Backend

```bash
cd landchain/backend
npm install
cp .env.example .env
# Fill in your keys in .env
npm start
```

### 3. Frontend

Open `http://localhost:3001` in your browser (served by the backend).

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/land/status | Fog node health |
| POST | /api/land/register | Register land (full pipeline) |
| GET | /api/land/:id | Get land record |
| GET | /api/land/:id/document | Fetch IPFS document |
| GET | /api/land/:id/history | Transfer history |
| POST | /api/land/:id/transfer | Transfer ownership |
| POST | /api/land/:id/verify | Fog node verification |

## Environment Variables

See `backend/.env.example` for all required keys:
- `SEPOLIA_RPC_URL` — Infura/Alchemy Sepolia endpoint
- `PRIVATE_KEY` — Deployer wallet private key
- `PINATA_API_KEY` / `PINATA_SECRET_KEY` — Pinata IPFS credentials
- `FOG_NODE_ID` / `FOG_NODE_REGION` — Fog node identity
