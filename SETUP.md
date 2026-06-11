# LandChain — Setup Guide

## Prerequisites
- Node.js v18+
- npm

---

## Step 1 — Install dependencies

Open two terminals:

**Terminal 1 (Smart Contract):**
```
cd landchain/smart-contract
npm install
```

**Terminal 2 (Backend):**
```
cd landchain/backend
npm install
```

---

## Step 2 — Configure environment

Edit `landchain/backend/.env`:

For **local testing** (no real ETH needed):
```
PORT=3001
SEPOLIA_RPC_URL=          ← leave blank
PRIVATE_KEY=              ← fill in Step 3
PINATA_API_KEY=           ← leave blank (uses local hash)
PINATA_SECRET_KEY=        ← leave blank
FOG_NODE_ID=FOG-NODE-001
FOG_NODE_REGION=PUNJAB-HARYANA
```

---

## Step 3 — Start local blockchain

**Terminal 1:**
```
cd landchain/smart-contract
npx hardhat node
```

This prints 20 test accounts with private keys like:
```
Account #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

Copy that private key into `backend/.env` as `PRIVATE_KEY=0xac0974...`

---

## Step 4 — Deploy the smart contract

**Terminal 2** (keep Terminal 1 running):
```
cd landchain/smart-contract
npm run deploy:local
```

Output:
```
LandRegistry deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3
Contract address saved to backend/contract-address.json
ABI updated in backend/abi/LandRegistry.json
```

---

## Step 5 — Start the backend

**Terminal 2:**
```
cd landchain/backend
npm start
```

Output:
```
LandChain backend running on http://localhost:3001
Network: Localhost Hardhat
```

---

## Step 6 — Open the frontend

Open your browser: **http://localhost:3001**

---

## Testing the full pipeline

1. Go to **Register Land** tab
2. Fill in: Land ID = `KH-2024-001`, Owner = `Rajan Kumar`, Address = `Punjab`, Area = `5000`
3. Paste the private key from Step 3
4. Click **Submit via Fog Node**
5. You should see: Extract → Hash → IPFS Upload → Blockchain all turn green
6. Go to **Search Record**, type `KH-2024-001` → see the record

---

## For Sepolia testnet (real deployment)

1. Get Sepolia ETH from https://sepoliafaucet.com
2. Get Infura/Alchemy RPC URL
3. Get Pinata keys from https://app.pinata.cloud
4. Fill all values in `.env`
5. Run: `npm run deploy:sepolia`
