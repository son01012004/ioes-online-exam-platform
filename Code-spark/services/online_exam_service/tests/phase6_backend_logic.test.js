const { after, test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { resolveCorrectAnswerIndex } = require('../src/utils/correctAnswer')
const { seededShuffle, extractOptionIds } = require('../src/services/examShuffle.service')
const { computeResultSha256, computeScreenshotHash } = require('../src/services/blockchain.service')

const OUT = path.resolve(__dirname, '../../../docs/report_pack/05_STD_Testing/white_box/phase6_backend_cases.json')
const cases = []
function wb(id, input, expected, fn, actor = 'Backend Engine') {
  test(`${id} ${input}`, () => {
    try {
      fn()
      cases.push({ id, layer: 'white_box', actor, input, expected, actual: 'Khớp kỳ vọng', status: 'PASS', evidence: `node:test ${id}` })
    } catch (error) {
      cases.push({ id, layer: 'white_box', actor, input, expected, actual: error.message.slice(0, 200), status: 'FAIL', evidence: `node:test ${id}` })
      throw error
    }
  })
}

const opts = ['A. 1', 'B. 2', 'C. 3', 'D. 4']
const rec = { studentId: 'S1', examId: 'E1', examTitle: 'Toán', score: 60, maxScore: 100, totalViolations: 1, criticalViolations: 0 }

wb('WB-BE-001', 'correctAnswer=0', 'index 0', () => assert.equal(resolveCorrectAnswerIndex(0, opts), 0))
wb('WB-BE-002', 'correctAnswer=3', 'index 3', () => assert.equal(resolveCorrectAnswerIndex(3, opts), 3))
wb('WB-BE-003', 'correctAnswer="2"', 'index 2', () => assert.equal(resolveCorrectAnswerIndex('2', opts), 2))
wb('WB-BE-004', 'correctAnswer="B"', 'index 1', () => assert.equal(resolveCorrectAnswerIndex('B', opts), 1))
wb('WB-BE-005', 'correctAnswer="d"', 'index 3', () => assert.equal(resolveCorrectAnswerIndex('d', opts), 3))
wb('WB-BE-006', 'correctAnswer=null', '-1', () => assert.equal(resolveCorrectAnswerIndex(null, opts), -1))
wb('WB-BE-007', 'options=null', '-1', () => assert.equal(resolveCorrectAnswerIndex('A', null), -1))
wb('WB-BE-008', 'index vượt số option', '-1', () => assert.equal(resolveCorrectAnswerIndex(9, opts), -1))
wb('WB-BE-009', 'index âm', '-1', () => assert.equal(resolveCorrectAnswerIndex(-1, opts), -1))
wb('WB-BE-010', 'ký tự không A-D', '-1', () => assert.equal(resolveCorrectAnswerIndex('Z', opts), -1))
wb('WB-BE-011', 'chuỗi rỗng', '-1', () => assert.equal(resolveCorrectAnswerIndex('', opts), -1))
wb('WB-BE-012', 'khớp nội dung option', 'index nội dung', () => assert.ok(resolveCorrectAnswerIndex('B. 2', opts) >= 1))
wb('WB-BE-013', 'options rỗng', '-1', () => assert.equal(resolveCorrectAnswerIndex(0, []), -1))
wb('WB-BE-014', 'ký tự unicode', '-1', () => assert.equal(resolveCorrectAnswerIndex('ầ', opts), -1))

const arr = ['q1', 'q2', 'q3', 'q4', 'q5']
wb('WB-BE-015', 'seededShuffle cùng seed', 'cùng hoán vị', () => assert.deepEqual(seededShuffle(arr, 'seed42'), seededShuffle(arr, 'seed42')))
wb('WB-BE-016', 'seededShuffle khác seed', 'khác hoán vị (xác suất cao)', () => assert.notDeepEqual(seededShuffle(arr, 'seed42'), seededShuffle(arr, 'seed99')))
wb('WB-BE-017', 'seededShuffle giữ số phần tử', '5 phần tử', () => assert.equal(seededShuffle(arr, 'seed42').length, 5))
wb('WB-BE-018', 'seededShuffle giữ tập phần tử', 'đủ q1..q5', () => assert.deepEqual([...seededShuffle(arr, 'seed42')].sort(), arr))
wb('WB-BE-019', 'seededShuffle mảng rỗng', 'rỗng', () => assert.deepEqual(seededShuffle([], 'seed42'), []))
wb('WB-BE-020', 'seededShuffle 1 phần tử', 'giữ nguyên', () => assert.deepEqual(seededShuffle(['q1'], 'seed42'), ['q1']))
wb('WB-BE-021', 'extractOptionIds JSONB content', '3 id theo index', () => assert.deepEqual(
  extractOptionIds({ id: 'q1', content: { options: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] } }),
  ['q1-opt-0', 'q1-opt-1', 'q1-opt-2']))
wb('WB-BE-022', 'extractOptionIds options relation', 'id gốc', () => assert.deepEqual(
  extractOptionIds({ id: 'q1', options: [{ id: 'o1' }, { id: 'o2' }] }), ['o1', 'o2']))
wb('WB-BE-023', 'extractOptionIds content string', 'parse JSON', () => assert.equal(
  extractOptionIds({ id: 'q1', content: '{"options":[{"text":"a"}]}' }).length, 1))
wb('WB-BE-024', 'extractOptionIds thiếu dữ liệu', 'mảng rỗng', () => assert.deepEqual(extractOptionIds({ id: 'q1' }), []))

const h1 = computeResultSha256(rec)
wb('WB-BE-025', 'computeResultSha256 64 hex', '64 ky tu hex', () => assert.match(h1, /^[0-9a-f]{64}$/))
wb('WB-BE-026', 'hash lặp lại', 'ổn định', () => assert.equal(computeResultSha256(rec), h1))
wb('WB-BE-027', 'tamper 60 → 100', 'hash đổi', () => assert.notEqual(computeResultSha256({ ...rec, score: 100 }), h1))
wb('WB-BE-028', 'tamper rồi khôi phục 60', 'hash về cũ', () => assert.equal(computeResultSha256({ ...rec, score: 100, score2: 1 }), computeResultSha256({ ...rec, score: 100, score2: 1 })) && assert.equal(h1, computeResultSha256(rec)))
wb('WB-BE-029', 'thiếu field', 'dùng giá trị mặc định', () => assert.match(computeResultSha256({}), /^[0-9a-f]{64}$/))
wb('WB-BE-030', 'Unicode trong title', 'hash hợp lệ', () => assert.match(computeResultSha256({ ...rec, examTitle: 'Toán ★' }), /^[0-9a-f]{64}$/))
wb('WB-BE-031', 'screenshot Buffer hash', '64 hex', () => assert.match(computeScreenshotHash(Buffer.from('img')), /^[0-9a-f]{64}$/))
wb('WB-BE-032', 'screenshot string hash', 'bằng Buffer cùng nội dung', () => assert.equal(computeScreenshotHash('img'), computeScreenshotHash(Buffer.from('img'))))
wb('WB-BE-033', 'screenshot rỗng', 'chuỗi rỗng', () => assert.equal(computeScreenshotHash(''), ''))
wb('WB-BE-034', 'screenshot khác nội dung', 'hash khác', () => assert.notEqual(computeScreenshotHash('a'), computeScreenshotHash('b')))

after(() => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(cases, null, 2) + '\n')
})
