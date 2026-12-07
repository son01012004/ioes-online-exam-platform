// scripts/deploy-contract.js
// Deploy contract ExamRecord len mang blockchain (Ganache local hoac Polygon Testnet).
//
// Cach dung:
//   node scripts/deploy-contract.js
//
// Bien moi truong can co:
//   BLOCKCHAIN_RPC_URL, BLOCKCHAIN_PRIVATE_KEY
//
// Sau khi deploy, in ra dinh huong cau hinh cho .env.

const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const ARTIFACT_PATH = path.resolve(__dirname, '../artifacts/ExamRecord.json');

async function main() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;

  if (!rpcUrl) {
    console.error('❌ Thiếu BLOCKCHAIN_RPC_URL');
    process.exit(1);
  }
  if (!privateKey) {
    console.error('❌ Thiếu BLOCKCHAIN_PRIVATE_KEY');
    process.exit(1);
  }
  if (!fs.existsSync(ARTIFACT_PATH)) {
    console.error(`❌ Không tìm thấy artifact ${ARTIFACT_PATH}. Chạy "node scripts/build-contract.js" trước.`);
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf-8'));

  const networkConfig = process.env.BLOCKCHAIN_CHAIN_ID
    ? { chainId: Number(process.env.BLOCKCHAIN_CHAIN_ID), name: process.env.BLOCKCHAIN_NETWORK || 'unknown' }
    : undefined;

  // ethers v6: new JsonRpcProvider(url, network, options)
  // batchMaxCount = 1: ganache-core 2.x crash ("Callback was already called") khi nhan
  // JSON-RPC batch. Ethers mac dinh batch 100 request.
  // staticNetwork + chainId de khong phai doi chieu lai network sau moi request.
  const provider = new ethers.JsonRpcProvider(rpcUrl, networkConfig, {
    cacheTimeout: 250,
    batchMaxCount: 1,
  });
  const wallet = new ethers.Wallet(privateKey.replace(/^ACCOUNT_PRIVATE_KEY=/, '').trim(), provider);

  console.log('RPC URL      :', rpcUrl);
  console.log('Deployer    :', wallet.address);

  const balance = await provider.getBalance(wallet.address);
  console.log('Balance      :', ethers.formatEther(balance), 'ETH');

  const network = await provider.getNetwork();
  console.log('Network      :', network.name, 'chainId =', network.chainId);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  // gasPrice phai gan tay: ethers v6 goi getFeeData() -> eth_maxPriorityFeePerGas khi
  // khong co gia tri, ganache 6 khong ho tro method nay. gasLimit phai <= block gas limit.
  const gasPrice = BigInt(await provider.send('eth_gasPrice', []));
  const contract = await factory.deploy({ gasPrice, gasLimit: 6000000 });
  await contract.waitForDeployment();

  const address = await contract.getAddress();

  console.log('');
  console.log('✅ Deploy thành công ExamRecord');
  console.log('   Contract address:', address);
  console.log('   Deploy tx       :', contract.deploymentTransaction()?.hash);
  console.log('');

  // Kiểm tra contract phản hồi đúng sau khi deploy.
  const stats = await contract.getStatistics();
  console.log('   getStatistics()  ->', {
    totalExams: Number(stats._totalExams),
    totalViolations: Number(stats._totalViolations),
    totalSessions: Number(stats._totalSessions),
    flaggedSessions: Number(stats._flaggedSessions),
  });

  const verify = await contract.verifyExamResult(1);
  console.log('   verifyExamResult(1) ->', verify);

  console.log('');
  console.log('📝 Thêm vào .env của online_exam_service:');
  console.log(`   BLOCKCHAIN_ENABLED=true`);
  console.log(`   BLOCKCHAIN_RPC_URL=${rpcUrl}`);
  console.log(`   BLOCKCHAIN_PRIVATE_KEY=${privateKey.replace(/^ACCOUNT_PRIVATE_KEY=/, '').trim()}`);
  console.log(`   EXAM_RECORD_CONTRACT_ADDRESS=${address}`);
  console.log(`   BLOCKCHAIN_NETWORK=${network.name}`);
  console.log(`   BLOCKCHAIN_CHAIN_ID=${network.chainId}`);
}

main().catch((error) => {
  console.error('❌ Deploy thất bại:', error);
  process.exit(1);
});
