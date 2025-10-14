import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const CONTRACT_NAME = "PrivateLoan";

// Relative path to backend deployments (from frontend/)
const rel = "../backend/deployments";

// Output dir in frontend
const outdir = path.resolve("./abi");
if (!fs.existsSync(outdir)) {
  fs.mkdirSync(outdir);
}

const dir = path.resolve(rel);
const line = "\n===================================================================\n";

if (!fs.existsSync(dir)) {
  console.error(`${line}Unable to locate ${rel}.${line}`);
  process.exit(1);
}

function readDeployment(chainName, chainId, contractName, optional) {
  const chainDeploymentDir = path.join(dir, chainName);
  if (!fs.existsSync(chainDeploymentDir)) {
    if (!optional) {
      console.error(`${line}Unable to locate '${chainDeploymentDir}' directory.${line}`);
      process.exit(1);
    }
    return undefined;
  }
  const jsonString = fs.readFileSync(
    path.join(chainDeploymentDir, `${contractName}.json`),
    "utf-8"
  );
  const obj = JSON.parse(jsonString);
  obj.chainId = chainId;
  return obj;
}

const deploySepolia = readDeployment("sepolia", 11155111, CONTRACT_NAME, true);
const deployLocalhost = readDeployment("localhost", 31337, CONTRACT_NAME, true);

const anyDeploy = deployLocalhost || deploySepolia;
if (!anyDeploy) {
  console.error(`${line}No deployments found for ${CONTRACT_NAME}.${line}`);
  process.exit(1);
}

const abi = (deployLocalhost?.abi ?? deploySepolia?.abi) ?? [];
const localhostAddress = deployLocalhost?.address ?? "0x0000000000000000000000000000000000000000";
const sepoliaAddress = deploySepolia?.address ?? "0x0000000000000000000000000000000000000000";

const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}ABI = ${JSON.stringify({ abi }, null, 2)} as const;
\n`;

const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${CONTRACT_NAME}Addresses = { 
  "11155111": { address: "${sepoliaAddress}", chainId: 11155111, chainName: "sepolia" },
  "31337": { address: "${localhostAddress}", chainId: 31337, chainName: "hardhat" },
};
`;

console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}ABI.ts`)}`);
console.log(`Generated ${path.join(outdir, `${CONTRACT_NAME}Addresses.ts`)}`);

fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}ABI.ts`), tsCode, "utf-8");
fs.writeFileSync(path.join(outdir, `${CONTRACT_NAME}Addresses.ts`), tsAddresses, "utf-8");


