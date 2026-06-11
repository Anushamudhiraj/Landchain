const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("Deploying LandRegistry contract...");

  const LandRegistry = await hre.ethers.getContractFactory("LandRegistry");
  const landRegistry = await LandRegistry.deploy();

  await landRegistry.waitForDeployment();

  const address = await landRegistry.getAddress();
  console.log(`LandRegistry deployed to: ${address}`);

  const deployData = {
    contractAddress: address,
    network: hre.network.name,
    deployedAt: new Date().toISOString(),
  };

  // Resolve path relative to this script file, not cwd
  const outputPath = path.resolve(__dirname, "../../backend/contract-address.json");
  fs.writeFileSync(outputPath, JSON.stringify(deployData, null, 2));
  console.log(`Contract address saved to: ${outputPath}`);

  // Also copy ABI from compiled artifacts to backend
  const artifactPath = path.resolve(
    __dirname,
    "../artifacts/contracts/LandRegistry.sol/LandRegistry.json"
  );
  const abiOutputPath = path.resolve(__dirname, "../../backend/abi/LandRegistry.json");

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    fs.writeFileSync(abiOutputPath, JSON.stringify(artifact.abi, null, 2));
    console.log("ABI updated in backend/abi/LandRegistry.json");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
