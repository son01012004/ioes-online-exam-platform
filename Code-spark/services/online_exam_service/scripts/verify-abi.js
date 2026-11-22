// scripts/verify-abi.js
// Kiem tra ABI bien dich tu ExamRecord.sol khop voi ABI frontend
// (web-frontend/src/features/blockchain/services/examRecordService.ts).
//
// Cach dung: node scripts/verify-abi.js

const fs = require('fs');
const path = require('path');

const ARTIFACT_PATH = path.resolve(__dirname, '../artifacts/ExamRecord.json');
const FRONTEND_ABI_PATH = path.resolve(
  __dirname,
  '../../../../web-frontend/src/features/blockchain/services/examRecordService.ts'
);

function loadFrontendAbi() {
  const source = fs.readFileSync(FRONTEND_ABI_PATH, 'utf-8');
  const match = source.match(/const EXAM_RECORD_ABI = \[([\s\S]*?)\];/);
  if (!match) {
    throw new Error('Khong tim thay EXAM_RECORD_ABI trong file frontend');
  }

  const entries = match[1]
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('"'))
    .map((line) => line.replace(/^"|",?$/g, ''));

  return entries.map((entry) => ({
    kind: entry.startsWith('event') ? 'event' : 'function',
    signature: entry,
  }));
}

/**
 * Chuan hoa "function foo(uint256 a) external view returns (bool)" thanh
 * "foo(uint256)" de so sanh voi ABI chuan bi dich.
 * Ho tro ca 2 dang: fragment bien dich (co inputs[]) va chuoi signature.
 */
function normalizeSignature(fragment) {
  const type = fragment.type || fragment.kind;
  if (type === 'function' || type === 'event') {
    const name = fragment.name || fragment.signature.match(/(?:function|event)\s+(\w+)/)?.[1];

    let inputs;
    if (Array.isArray(fragment.inputs)) {
      inputs = fragment.inputs.map((i) => i.type);
    } else {
      const inputMatch = fragment.signature.match(/\(([^)]*)\)/);
      inputs = (inputMatch ? inputMatch[1] : '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.split(/\s+/)[0]);
    }

    return `${name}(${inputs.join(',')})`;
  }

  return null;
}

function main() {
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf-8'));
  const frontendEntries = loadFrontendAbi();

  const contractSigs = new Set(
    artifact.abi
      .filter((f) => f.type === 'function' || f.type === 'event')
      .map((f) => normalizeSignature(f))
      .filter(Boolean)
  );

  const frontendSigs = new Set(frontendEntries.map((e) => normalizeSignature(e)));

  const missing = [...frontendSigs].filter((sig) => !contractSigs.has(sig));
  const extra = [...contractSigs].filter((sig) => !frontendSigs.has(sig));

  console.log(`Frontend entries: ${frontendSigs.size}`);
  console.log(`Contract entries: ${contractSigs.size}`);

  if (missing.length === 0) {
    console.log('✅ Tat ca entry cua frontend deu ton tai trong contract.');
  } else {
    console.error('❌ Thiếu trong contract:');
    missing.forEach((sig) => console.error(`   - ${sig}`));
  }

  if (extra.length > 0) {
    console.log('ℹ️  Contract có thêm (không ảnh hưởng frontend):');
    extra.forEach((sig) => console.log(`   + ${sig}`));
  }

  if (missing.length > 0) {
    process.exit(1);
  }
}

main();
