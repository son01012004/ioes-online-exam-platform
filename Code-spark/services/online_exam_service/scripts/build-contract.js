// scripts/build-contract.js
// Bien dich ExamRecord.sol thanh artifact (ABI + bytecode) cho online_exam_service.
//
// Cach dung:
//   node scripts/build-contract.js
//
// Ket qua: artifacts/ExamRecord.json

const fs = require('fs');
const path = require('path');
const solc = require('solc');

const CONTRACTS_DIR = path.resolve(__dirname, '../contracts');
const ARTIFACTS_DIR = path.resolve(__dirname, '../artifacts');
const CONTRACT_FILE = 'ExamRecord.sol';

function findImports(importPath) {
  const candidates = [
    path.resolve(CONTRACTS_DIR, importPath),
    path.resolve(__dirname, '../node_modules', importPath),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return { contents: fs.readFileSync(candidate, 'utf-8') };
    }
  }
  return { error: `Khong tim thay file import: ${importPath}` };
}

function compile() {
  const source = fs.readFileSync(path.resolve(CONTRACTS_DIR, CONTRACT_FILE), 'utf-8');

  const input = {
    language: 'Solidity',
    sources: {
      [CONTRACT_FILE]: { content: source },
    },
    settings: {
      // Ganache core 2.x (Ganache CLI 6.12) chi ho tro EVM toi Berlin.
      // Target mac dinh cua solc 0.8.20 la Shanghai (PUSH0) -> "invalid opcode".
      evmVersion: 'istanbul',
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));

  const errors = (output.errors || []).filter((e) => e.severity === 'error');
  const warnings = (output.errors || []).filter((e) => e.severity === 'warning');

  warnings.forEach((w) => console.warn(`[SOLC WARNING] ${w.formattedMessage}`));

  if (errors.length > 0) {
    errors.forEach((e) => console.error(`[SOLC ERROR] ${e.formattedMessage}`));
    process.exit(1);
  }

  const contract = output.contracts?.[CONTRACT_FILE]?.ExamRecord;
  if (!contract) {
    console.error(`Khong tim thay contract ExamRecord trong ket qua bien dich.`);
    process.exit(1);
  }

  const artifact = {
    contractName: 'ExamRecord',
    sourceName: CONTRACT_FILE,
    compiler: `solc ${solc.version()}`,
    abi: contract.abi,
    bytecode: `0x${contract.evm.bytecode.object}`,
    deployedBytecode: `0x${contract.evm.deployedBytecode.object}`,
  };

  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const outPath = path.resolve(ARTIFACTS_DIR, 'ExamRecord.json');
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2));

  console.log(`✅ Bien dich thanh cong: ${outPath}`);
  console.log(`   solc: ${artifact.compiler}`);
  console.log(`   so luong function/event trong ABI: ${contract.abi.length}`);
  console.log(`   bytecode size: ${(artifact.bytecode.length - 2) / 2} bytes`);
  return artifact;
}

compile();
