/**
 * IPFS / Pinata Gateway Integration
 * Uploads land documents and JSON data to IPFS via Pinata.
 * Based on: Section III-D of the paper (Ethereum + IPFS + Pinata)
 */

const axios = require("axios");
const FormData = require("form-data");

const PINATA_API_URL = "https://api.pinata.cloud";

function getHeaders(isJson = false) {
  return {
    pinata_api_key: process.env.PINATA_API_KEY,
    pinata_secret_api_key: process.env.PINATA_SECRET_KEY,
    ...(isJson ? { "Content-Type": "application/json" } : {}),
  };
}

/**
 * Upload a file buffer to IPFS via Pinata
 * Returns the IPFS CID (hash)
 */
async function uploadFileToIPFS(fileBuffer, fileName) {
  const formData = new FormData();
  formData.append("file", fileBuffer, { filename: fileName });

  const metadata = JSON.stringify({ name: fileName });
  formData.append("pinataMetadata", metadata);

  const response = await axios.post(
    `${PINATA_API_URL}/pinning/pinFileToIPFS`,
    formData,
    {
      maxBodyLength: Infinity,
      headers: {
        ...formData.getHeaders(),
        ...getHeaders(),
      },
    }
  );

  return response.data.IpfsHash;
}

/**
 * Upload a JSON object to IPFS via Pinata
 * Returns the IPFS CID
 */
async function uploadJSONToIPFS(jsonData, name = "land-record") {
  const body = {
    pinataContent: jsonData,
    pinataMetadata: { name },
  };

  const response = await axios.post(
    `${PINATA_API_URL}/pinning/pinJSONToIPFS`,
    body,
    { headers: getHeaders(true) }
  );

  return response.data.IpfsHash;
}

/**
 * Retrieve JSON data from IPFS via Pinata gateway
 */
async function getFromIPFS(cid) {
  const url = `https://gateway.pinata.cloud/ipfs/${cid}`;
  const response = await axios.get(url);
  return response.data;
}

/**
 * Unpin (delete) a file from Pinata
 */
async function unpinFromIPFS(cid) {
  await axios.delete(`${PINATA_API_URL}/pinning/unpin/${cid}`, {
    headers: getHeaders(),
  });
}

module.exports = { uploadFileToIPFS, uploadJSONToIPFS, getFromIPFS, unpinFromIPFS };
