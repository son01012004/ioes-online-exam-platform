// file: src/services/blockchain.service.js
//
// Tinh toan hash SHA-256 ket qua thi va ghi len Smart Contract ExamRecord.
//
// Cau hinh qua .env (linh hoat cho Ganache local hoac Polygon Testnet):
//   BLOCKCHAIN_ENABLED=true
//   BLOCKCHAIN_RPC_URL=http://127.0.0.1:8545
//   BLOCKCHAIN_PRIVATE_KEY=0x...
//   EXAM_RECORD_CONTRACT_ADDRESS=0x...
//   BLOCKCHAIN_NETWORK=ganache|polygon-amoy|...
//   BLOCKCHAIN_TIMEOUT_MS=30000

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const ARTIFACT_PATH = path.resolve(__dirname, '../../artifacts/ExamRecord.json');

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

let contract = null;
let provider = null;
let signer = null;
let initError = null;
let initAttempted = false;

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function isEnabled() {
  return String(process.env.BLOCKCHAIN_ENABLED || '').toLowerCase() === 'true';
}

function loadArtifact() {
  if (!fs.existsSync(ARTIFACT_PATH)) {
    throw new Error(
      `Khong tim thay artifact contract tai ${ARTIFACT_PATH}. ` +
      'Chay "node scripts/build-contract.js" de bien dich contract.'
    );
  }
  return JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf-8'));
}

/**
 * Khoi tao provider/signer/contract. That bai 1 lan, cac lan sau dung lai ket qua.
 * Neu cau hinh sai, ghi nhan loi va de service chay binh thuong (khong chan luong thi).
 */
function ensureInitialized() {
  if (initAttempted) {
    return { ok: contract !== null, error: initError };
  }
  initAttempted = true;

  if (!isEnabled()) {
    initError = 'BLOCKCHAIN_ENABLED chua duoc bat';
    return { ok: false, error: initError };
  }

  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;
  const contractAddress = process.env.EXAM_RECORD_CONTRACT_ADDRESS;

  if (!rpcUrl) {
    initError = 'Thieu BLOCKCHAIN_RPC_URL';
    return { ok: false, error: initError };
  }
  if (!privateKey) {
    initError = 'Thieu BLOCKCHAIN_PRIVATE_KEY';
    return { ok: false, error: initError };
  }
  if (!contractAddress || contractAddress.toLowerCase() === ZERO_ADDRESS) {
    initError = 'Thieu EXAM_RECORD_CONTRACT_ADDRESS (hay deploy contract truoc)';
    return { ok: false, error: initError };
  }

  try {
    const artifact = loadArtifact();

    // ethers v6: new JsonRpcProvider(url, network, options).
    //
    // KHONG dat cacheTimeout = -1: che do nay tat cache cua provider, lam
    // provider.on(hash, ...) (co so cua tx.wait()) khong bao gio chay ->
    // tx.wait() treo vo han.
    // Nonce duoc quan ly rieng (nextNonce()).
    // batchMaxCount = 1: Ganache CLI 6.x (ganache-core 2.x) crash ("Callback was already
    // called") khi nhan request JSON-RPC batch. Ethers mac dinh batch 100 request.
    const providerOptions = { cacheTimeout: 250, batchMaxCount: 1 };
    const network = process.env.BLOCKCHAIN_CHAIN_ID
      ? { chainId: Number(process.env.BLOCKCHAIN_CHAIN_ID), name: process.env.BLOCKCHAIN_NETWORK || 'unknown' }
      : undefined;

    provider = new ethers.JsonRpcProvider(rpcUrl, network, providerOptions);

    const cleanKey = privateKey.replace(/^ACCOUNT_PRIVATE_KEY=/, '').trim();
    signer = new ethers.Wallet(cleanKey, provider);

    contract = new ethers.Contract(contractAddress, artifact.abi, signer);

    console.log('[BLOCKCHAIN] ✅ Da khoi tao ExamRecord contract:', contractAddress);
    console.log('[BLOCKCHAIN]    RPC:', rpcUrl);
    console.log('[BLOCKCHAIN]    Network:', process.env.BLOCKCHAIN_NETWORK || 'unknown');
    console.log('[BLOCKCHAIN]    Signer:', signer.address);
  } catch (error) {
    initError = error.message;
    contract = null;
    console.warn('[BLOCKCHAIN] ⚠️  Khong the khoi tao blockchain service:', error.message);
  }

  return { ok: contract !== null, error: initError };
}

function getContract() {
  const { ok, error } = ensureInitialized();
  if (!ok) {
    throw new Error(error || 'Blockchain service chua san sang');
  }
  return contract;
}

function getProvider() {
  ensureInitialized();
  if (!provider) {
    throw new Error(initError || 'Blockchain provider chua san sang');
  }
  return provider;
}

// ---------------------------------------------------------------------------
// Hash helpers
// ---------------------------------------------------------------------------

/**
 * SHA-256 (hex) cua ho so bai thi.
 * Tap hop du lieu: ma thi sinh, ma de, diem, tong so loi vi pham.
 *
 * @param {object} record
 * @param {string} record.studentId   - UUID thi sinh
 * @param {string} record.examId      - UUID/ma de thi
 * @param {string} record.examTitle   - ten de thi
 * @param {number} record.score       - diem
 * @param {number} record.maxScore    - diem toi da
 * @param {number} record.totalViolations - tong so loi vi pham
 * @param {number} record.criticalViolations - so loi vi pham nghiem trong
 * @returns {string} hex SHA-256 (64 ky tu)
 */
function computeResultSha256(record) {
  const canonical = [
    record.studentId || '',
    record.examId || '',
    record.examTitle || '',
    String(record.score ?? 0),
    String(record.maxScore ?? 0),
    String(record.totalViolations ?? 0),
    String(record.criticalViolations ?? 0),
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * SHA-256 cua anh chup vi pham (chi luu hash len chain, khong luu anh).
 * @param {Buffer|string} payload
 * @returns {string} hex SHA-256
 */
function computeScreenshotHash(payload) {
  if (!payload) return '';
  const buffer = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Dia chi ví on-chain dinh danh cho mot thi sinh.
 * Suy ra tu UUID de moi thi sinh co mot dia chi on-chain on dinh,
 * khong phu thuoc việc sinh vien da lien ket MetaMask hay chua.
 */
function deriveStudentAddress(studentId) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(`exam-record:student:${studentId}`));
  return ethers.getAddress(`0x${hash.slice(-40)}`);
}

/**
 * Chuyen examId (UUID) thanh so nguyen on-chain.
 * Dung keccak256 de sinh ID 256-bit de trung va xac dinh, khong de chon.
 */
function toChainExamId(examId) {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(`exam-record:exam:${examId}`));
  return BigInt(hash);
}

/**
 * Tinh hash ket qua theo dung cong thuc cua contract:
 * keccak256(abi.encodePacked(examId, student, score, maxScore, timeSpent, totalViolations, criticalViolations))
 * Dung de doi soat voi gia tri contract tinh.
 */
function computeChainResultHash(params) {
  const {
    examId,
    student,
    score,
    maxScore,
    timeSpent,
    totalViolations,
    criticalViolations,
  } = params;

  return ethers.keccak256(
    ethers.solidityPacked(
      ['uint256', 'address', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256'],
      [
        BigInt(examId),
        student,
        BigInt(score),
        BigInt(maxScore),
        BigInt(timeSpent),
        BigInt(totalViolations),
        BigInt(criticalViolations),
      ]
    )
  );
}

// ---------------------------------------------------------------------------
// Giao dich
// ---------------------------------------------------------------------------

/**
 * Cho mot giao dich duoc xac nhan, kem gioi han thoi gian.
 *
 * Luu y: ethers v6 co chu ky wait(confirms, timeout) - truyen mot so duy nhat
 * vao thuong duoc hieu la "so confirmations can doi", khong phai la timeout.
 * Vi vay phai goi wait(1, timeout).
 */
async function waitForTx(tx) {
  const timeout = parseInt(process.env.BLOCKCHAIN_TIMEOUT_MS, 10) || 30000;
  return tx.wait(1, timeout);
}

/**
 * Gui mot giao dich va tu quan ly nonce.
 *
 * Ly do can chu dong quan ly nonce: chuoi giao dich trong mot lan nop bai
 * (start -> record violation -> complete) gui lien tiep. Provider cua ethers
 * tra nonce "pending" co do tre, nen giao dich sau se dung nonce da cu
 * va bi Ganache/Polygon tu choi voi "tx doesn't have the correct nonce".
 *
 * Cach nay: doc nonce "pending" moi truoc moi giao dich, va giu mot hang doi
 * de khong hai request nao dung cung mot nonce.
 */
let nonceQueue = Promise.resolve();
let localNonce = null;

async function nextNonce() {
  const address = await signer.getAddress();
  const pending = await provider.getTransactionCount(address, 'pending');
  const nonce = localNonce === null || pending > localNonce ? pending : localNonce;
  localNonce = nonce + 1;
  return nonce;
}

/**
 * Serialise cac giao dich de khong tranh nhau va con dung.
 */
function enqueue(task) {
  const result = nonceQueue.then(task, task);
  nonceQueue = result.then(() => undefined, () => undefined);
  return result;
}

/**
 * Overrides chung cho moi giao dich.
 *
 * gasPrice phai duoc gan tay: ethers v6 se goi getFeeData() -> eth_maxPriorityFeePerGas
 * khi khong co gia tri, ganache 6 khong ho tro method nay va se lam crash node.
 */
async function txOverrides() {
  const overrides = { nonce: await nextNonce() };
  const gasPrice = await getGasPrice();
  if (gasPrice) {
    overrides.gasPrice = gasPrice;
  }
  return overrides;
}

/**
 * Doc gasPrice truc tiep tu node (eth_gasPrice) - tranh goi getFeeData() cua ethers.
 */
async function getGasPrice() {
  try {
    const value = await provider.send('eth_gasPrice', []);
    return BigInt(value);
  } catch (error) {
    return null;
  }
}

/**
 * Mo phien thi tren chain. Tra ve sessionId on-chain.
 */
async function startExamSession({ examId, studentId, examTitle }) {
  return enqueue(async () => {
    const c = getContract();
    const chainExamId = toChainExamId(examId);
    const student = deriveStudentAddress(studentId);

    const tx = await c.startExamSession(chainExamId, student, examTitle || '', await txOverrides());
    const receipt = await waitForTx(tx);

    const sessionId = await extractSessionId(c, receipt);
    if (sessionId === null) {
      throw new Error('Khong doc duoc sessionId tu event ExamSessionStarted');
    }

    return { sessionId, txHash: tx.hash, studentAddress: student, chainExamId: chainExamId.toString() };
  });
}

/**
 * Ghi mot vi pham gian lan len chain.
 */
async function recordViolation({ sessionId, violationType, severity, confidence, description, screenshotHash }) {
  return enqueue(async () => {
    const c = getContract();

    const tx = await c.recordCheatingViolation(
      BigInt(sessionId),
      Number(violationType),
      Number(severity),
      BigInt(Math.round(confidence || 0)),
      description || '',
      screenshotHash || '',
      await txOverrides()
    );
    await waitForTx(tx);

    return tx.hash;
  });
}

/**
 * Hoan tat phien thi: ghi diem + hash ket qua len chain.
 */
async function completeExamSession({ sessionId, score, maxScore, timeSpent, examTitle }) {
  return enqueue(async () => {
    const c = getContract();

    const tx = await c.completeExamSession(
      BigInt(sessionId),
      BigInt(Math.round(score || 0)),
      BigInt(Math.round(maxScore || 0)),
      BigInt(Math.round(timeSpent || 0)),
      examTitle || '',
      await txOverrides()
    );
    await waitForTx(tx);

    return tx.hash;
  });
}

/**
 * Doc hash ket qua da ghi tren chain cho mot session.
 */
async function getSessionResultHash(sessionId) {
  const c = getContract();
  return c.getSessionResultHash(BigInt(sessionId));
}

/**
 * Lay chi tiet phien thi tren chain.
 */
async function getExamSession(sessionId) {
  const c = getContract();
  const s = await c.getExamSession(BigInt(sessionId));
  return {
    examId: s.examId.toString(),
    student: s.student,
    startTime: Number(s.startTime),
    endTime: Number(s.endTime),
    isCompleted: s.isCompleted,
    totalViolations: Number(s.totalViolations),
    criticalViolations: Number(s.criticalViolations),
    isFlagged: s.isFlagged,
  };
}

/**
 * Lay trang thai xac nhan giao dich (pending/success/failed) + so block xac nhan.
 */
async function getTransactionStatus(txHash) {
  if (!txHash) return { status: 'unknown', confirmations: 0, blockNumber: null };

  const p = getProvider();
  try {
    const receipt = await p.getTransactionReceipt(txHash);
    if (!receipt) {
      return { status: 'pending', confirmations: 0, blockNumber: null };
    }

    const latestBlock = await p.getBlockNumber();
    const confirmations = latestBlock - Number(receipt.blockNumber) + 1;

    return {
      status: receipt.status === 1 ? 'success' : 'failed',
      confirmations,
      blockNumber: Number(receipt.blockNumber),
    };
  } catch (error) {
    return { status: 'unknown', confirmations: 0, blockNumber: null, error: error.message };
  }
}

/**
 * Doc so lieu thong ke tren chain.
 */
async function getStatistics() {
  const c = getContract();
  const s = await c.getStatistics();
  return {
    totalExams: Number(s._totalExams),
    totalViolations: Number(s._totalViolations),
    totalSessions: Number(s._totalSessions),
    flaggedSessions: Number(s._flaggedSessions),
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Doc sessionId tu event ExamSessionStarted trong receipt.
 */
async function extractSessionId(contractInstance, receipt) {
  for (const log of receipt.logs) {
    try {
      const parsed = contractInstance.interface.parseLog(log);
      if (parsed && parsed.name === 'ExamSessionStarted') {
        return Number(parsed.args.sessionId);
      }
    } catch {
      // log khong phai event cua contract nay - bo qua
    }
  }
  return null;
}

/**
 * Kiem tra blockchain co san sang de ghi hay khong (khong nem loi).
 */
function isAvailable() {
  const { ok } = ensureInitialized();
  return ok;
}

function getStatus() {
  const { ok, error } = ensureInitialized();
  return {
    enabled: isEnabled(),
    available: ok,
    error: ok ? null : error,
    contractAddress: process.env.EXAM_RECORD_CONTRACT_ADDRESS || null,
    rpcUrl: process.env.BLOCKCHAIN_RPC_URL || null,
    network: process.env.BLOCKCHAIN_NETWORK || null,
  };
}

/**
 * Reset trang thai khoi tao (dung cho test).
 */
function reset() {
  contract = null;
  provider = null;
  signer = null;
  initError = null;
  initAttempted = false;
  localNonce = null;
  nonceQueue = Promise.resolve();
}

module.exports = {
  isEnabled,
  isAvailable,
  getStatus,
  reset,
  computeResultSha256,
  computeScreenshotHash,
  deriveStudentAddress,
  toChainExamId,
  computeChainResultHash,
  startExamSession,
  recordViolation,
  completeExamSession,
  getSessionResultHash,
  getExamSession,
  getTransactionStatus,
  getStatistics,
};
