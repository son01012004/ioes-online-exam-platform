// scripts/prime-escrow.js
// Make this script runnable with plain `node` (without hardhat CLI)
require("dotenv").config();
const { ethers } = require("ethers");

async function main() {
  const {
    WEB3_PROVIDER_URL,
    CONTRACT_ADDRESS,
    ESCROW_CONTRACT_ADDRESS,
    ACCOUNT_PRIVATE_KEY,
  } = process.env;

  if (!WEB3_PROVIDER_URL) {
    throw new Error("WEB3_PROVIDER_URL is missing in .env");
  }
  if (!CONTRACT_ADDRESS || !ESCROW_CONTRACT_ADDRESS || !ACCOUNT_PRIVATE_KEY) {
    throw new Error("CONTRACT_ADDRESS, ESCROW_CONTRACT_ADDRESS, or ACCOUNT_PRIVATE_KEY is missing in .env");
  }

  const provider = new ethers.JsonRpcProvider(WEB3_PROVIDER_URL);
  const adminWallet = new ethers.Wallet(ACCOUNT_PRIVATE_KEY, provider);

  // Minimal ERC20 ABI for balanceOf / approve / transferFrom
  const erc20Abi = [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
  ];

  // Minimal Escrow ABI for deposit
  const escrowAbi = [
    "function deposit(uint256 amount)",
  ];

  const token = new ethers.Contract(CONTRACT_ADDRESS, erc20Abi, adminWallet);
  const escrow = new ethers.Contract(ESCROW_CONTRACT_ADDRESS, escrowAbi, adminWallet);

  // 500,000 tokens with 18 decimals
  const amountToPrime = ethers.parseUnits("500000", 18);

  console.log(`WEB3_PROVIDER_URL: ${WEB3_PROVIDER_URL}`);
  console.log(`Admin: ${adminWallet.address}`);
  console.log(`Token: ${CONTRACT_ADDRESS}`);
  console.log(`Escrow: ${ESCROW_CONTRACT_ADDRESS}`);

  // Verify bytecode exists at token address to avoid BAD_DATA
  const code = await provider.getCode(CONTRACT_ADDRESS);
  if (code === "0x") {
    throw new Error(`No contract deployed at ${CONTRACT_ADDRESS} on ${WEB3_PROVIDER_URL}`);
  }

  console.log(`Kiểm tra số dư token của Admin...`);
  const adminBal = await token.balanceOf(adminWallet.address);
  console.log(`Số dư Admin: ${ethers.formatUnits(adminBal, 18)} tokens`);
  if (adminBal < amountToPrime) {
    throw new Error("Ví Admin không đủ token để nạp vào Escrow.");
  }

  const currentEscrowBal = await token.balanceOf(ESCROW_CONTRACT_ADDRESS);
  console.log(`Số dư Escrow hiện tại: ${ethers.formatUnits(currentEscrowBal, 18)} tokens`);
  if (currentEscrowBal >= amountToPrime) {
    console.log("✅ Escrow đã đủ số dư, không cần nạp thêm.");
    return;
  }
  // Legacy gas: ganache 7 crash khi ethers hỏi eth_maxPriorityFeePerGas, và từ chối
  // tx khi gasPrice thấp hơn base fee -> dùng type 0 với gasPrice cao hơn.
  const legacyGasPrice = ethers.parseUnits("20", "gwei");

  // Ganache 7 crash khi ethers hỏi eth_maxPriorityFeePerGas, nên ký tx thủ công
  // với type 0 (legacy) thay vì để ethers tự populate.
  const sendLegacy = async (to, data, gasLimit) => {
    const nonce = await provider.getTransactionCount(adminWallet.address, "pending");
    const chainId = Number((await provider.getNetwork()).chainId);
    const raw = await adminWallet.signTransaction({
      to,
      data,
      nonce,
      gasPrice: legacyGasPrice,
      gasLimit,
      type: 0,
      chainId
    });
    const tx = await provider.broadcastTransaction(raw);
    await tx.wait();
    // Ganache lỗi "Callback was already called" khi nhận request mới ngay sau khi
    // poll receipt -> chờ một nhịp trước khi gửi tx kế tiếp.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return tx;
  };

  console.log(`\nBước 1: Approve Escrow được phép tiêu 500k tokens...`);
  const approveData = token.interface.encodeFunctionData("approve", [
    ESCROW_CONTRACT_ADDRESS,
    amountToPrime
  ]);
  const approveTx = await sendLegacy(CONTRACT_ADDRESS, approveData, 200000);
  console.log(`✅ Approve thành công: ${approveTx.hash}`);

  console.log(`\nBước 2: Gọi escrow.deposit(500k)...`);
  const depositData = escrow.interface.encodeFunctionData("deposit", [amountToPrime]);
  const depositTx = await sendLegacy(ESCROW_CONTRACT_ADDRESS, depositData, 300000);
  console.log(`✅ Nạp vào Escrow thành công: ${depositTx.hash}`);

  // Reuse ERC20 balanceOf to verify escrow balance
  const escrowBal = await token.balanceOf(ESCROW_CONTRACT_ADDRESS);
  console.log(`💰 Số dư Escrow hiện tại: ${ethers.formatUnits(escrowBal, 18)} tokens`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});