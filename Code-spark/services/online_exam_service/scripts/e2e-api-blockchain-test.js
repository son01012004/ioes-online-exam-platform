// scripts/e2e-api-blockchain-test.js
// Kiem chung API frontend goi: nop bai -> /api/submissions/:id/blockchain
//
// Cach dung:
//   node scripts/e2e-api-blockchain-test.js
//
// Yeu cau: online_exam_service dang chay (port 9004) + Ganache + contract da deploy.

const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');

const db = require('../src/models');

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:9004';
const JWT_SECRET = process.env.JWT_SECRET || 'REPLACE_ME_WITH_A_RANDOM_64_CHARACTER_SECRET_FROM_openssl_rand_base64_64';

const STUDENT_ID = uuidv4();
const INSTRUCTOR_ID = uuidv4();

let createdQuizId = null;
let createdSubmissionId = null;
const createdQuestionIds = [];
const createdOptionIds = [];

const results = [];

function check(name, passed, detail = '') {
	results.push({ name, passed, detail });
	console.log(`${passed ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
	return passed;
}

function section(title) {
	console.log(`\n${'-'.repeat(60)}`);
	console.log(title);
	console.log('-'.repeat(60));
}

function authHeaders(userId) {
	const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '24h' });
	return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function seedQuiz() {
	const quizId = uuidv4();
	createdQuizId = quizId;

	await db.Quiz.create({
		id: quizId,
		title: 'Bai thi E2E API Blockchain',
		description: 'Du lieu cho test API blockchain',
		passScore: 50,
		status: 'PUBLISHED',
		createdBy: INSTRUCTOR_ID,
	});

	const questionIds = [];
	const correctOptionIds = [];

	for (let i = 0; i < 2; i++) {
		const questionId = uuidv4();
		questionIds.push(questionId);
		createdQuestionIds.push(questionId);

		await db.Question.create({
			id: questionId,
			quizId,
			type: 'MULTIPLE_CHOICE',
			text: `Cau hoi so ${i + 1}`,
			content: null,
			score: 1,
			displayOrder: i,
		});

		const correctOptionId = uuidv4();
		correctOptionIds.push(correctOptionId);
		createdOptionIds.push(correctOptionId);

		await db.QuestionOption.create({
			id: correctOptionId,
			questionId,
			content: 'Dap an dung',
			isCorrect: true,
		});
		await db.QuestionOption.create({
			id: uuidv4(),
			questionId,
			content: 'Dap an sai',
			isCorrect: false,
		});

		await db.ExamQuestion.create({ examId: quizId, questionId, displayOrder: i });
	}

	console.log(`   Tao quiz ${quizId}`);
	return { quizId, questionIds, correctOptionIds };
}

async function cleanup() {
	console.log('\n🧹 Dọn dữ liệu test...');
	try {
		if (createdSubmissionId) {
			await db.ExamBlockchainRecord.destroy({ where: { submissionId: createdSubmissionId } });
			await db.Answer.destroy({ where: { submissionId: createdSubmissionId } });
			await db.QuizSubmission.destroy({ where: { id: createdSubmissionId } });
		}
		if (createdQuizId) {
			await db.ExamQuestion.destroy({ where: { examId: createdQuizId } });
			if (createdQuestionIds.length) {
				await db.QuestionOption.destroy({ where: { questionId: { [db.Sequelize.Op.in]: createdQuestionIds } } });
				await db.Question.destroy({ where: { id: { [db.Sequelize.Op.in]: createdQuestionIds } } });
			}
			await db.Quiz.destroy({ where: { id: createdQuizId }, force: true });
		}
		console.log('   ✅ Đã xoá dữ liệu test');
	} catch (error) {
		console.warn('   ⚠️  Dọn dữ liệu lỗi:', error.message);
	}
}

async function main() {
	console.log('\n🧪 E2E API TEST — Endpoint blockchain của online_exam_service\n');
	console.log(`   Base URL: ${BASE_URL}\n`);

	section('1. Kiểm tra GET /api/blockchain/status');
	const statusRes = await fetch(`${BASE_URL}/api/blockchain/status`, {
		headers: authHeaders(STUDENT_ID),
	});
	const statusBody = await statusRes.json();
	check('HTTP 200', statusRes.status === 200, `status=${statusRes.status}`);
	check('Blockchain available', statusBody?.data?.available === true, JSON.stringify(statusBody?.data));

	section('2. Tao du lieu bai thi');
	const { quizId, questionIds, correctOptionIds } = await seedQuiz();

	const submissionId = uuidv4();
	createdSubmissionId = submissionId;
	await db.QuizSubmission.create({
		id: submissionId,
		quizId,
		studentId: STUDENT_ID,
		startedAt: new Date(Date.now() - 180000),
		isFinal: false,
	});
	console.log(`   Tao submission ${submissionId}`);

	section('3. Nop bai qua API');
	const submitRes = await fetch(`${BASE_URL}/api/submissions/${submissionId}/submit`, {
		method: 'POST',
		headers: authHeaders(STUDENT_ID),
		body: JSON.stringify({
			answers: questionIds.map((questionId, index) => ({
				questionId,
				selectedOptionId: correctOptionIds[index],
			})),
		}),
	});
	const submitBody = await submitRes.json();
	check('HTTP 200 khi nop bai', submitRes.status === 200, `status=${submitRes.status}`);
	check('Nop bai thanh cong', submitBody?.success === true, submitBody?.message);
	check('Diem = 100', submitBody?.data?.score === 100, `score=${submitBody?.data?.score}`);
	check('Tra ve TxHash', Boolean(submitBody?.data?.blockchainTxHash), submitBody?.data?.blockchainTxHash);
	check(
		'Trang thai blockchain = SUCCESS',
		submitBody?.data?.blockchainStatus === 'SUCCESS',
		submitBody?.data?.blockchainStatus
	);

	section('4. GET /api/submissions/:id/blockchain');
	const verifyRes = await fetch(`${BASE_URL}/api/submissions/${submissionId}/blockchain`, {
		headers: authHeaders(STUDENT_ID),
	});
	const verifyBody = await verifyRes.json();
	check('HTTP 200', verifyRes.status === 200, `status=${verifyRes.status}`);
	check('API success', verifyBody?.success === true);
	check('verified = true', verifyBody?.data?.verified === true, verifyBody?.data?.message);
	check('Co TxHash', Boolean(verifyBody?.data?.txHash), verifyBody?.data?.txHash);
	check('Co resultHash SHA-256', /^[0-9a-f]{64}$/.test(verifyBody?.data?.resultHash || ''));
	check('Co chainResultHash keccak256', /^0x[0-9a-f]{64}$/i.test(verifyBody?.data?.chainResultHash || ''));
	check('Co 3 buoc kiem tra', (verifyBody?.data?.checks || []).length === 3);
	(verifyBody?.data?.checks || []).forEach((c) => {
		check(`  ${c.name}`, c.passed === true, c.detail);
	});

	section('5. GET /api/submissions/:id/result (co blockchain info)');
	const resultRes = await fetch(`${BASE_URL}/api/submissions/${submissionId}/result`, {
		headers: authHeaders(STUDENT_ID),
	});
	const resultBody = await resultRes.json();
	check('HTTP 200', resultRes.status === 200, `status=${resultRes.status}`);
	check('Result co field blockchain', resultBody?.data?.blockchain !== undefined);
	check('Blockchain status = SUCCESS', resultBody?.data?.blockchain?.status === 'SUCCESS');
	check('Blockchain co TxHash', Boolean(resultBody?.data?.blockchain?.txHash));

	section('6. Chan truy cap trai phien');
	const otherHeaders = authHeaders(uuidv4());
	const forbiddenRes = await fetch(`${BASE_URL}/api/submissions/${submissionId}/blockchain`, {
		headers: otherHeaders,
	});
	check('HTTP 404/403 khi dung tai khoan khac', [403, 404].includes(forbiddenRes.status), `status=${forbiddenRes.status}`);

	const passed = results.filter((r) => r.passed).length;
	const failed = results.length - passed;

	console.log(`\n${'='.repeat(60)}`);
	console.log(`KẾT QUẢ: ${passed}/${results.length} PASS, ${failed} FAIL`);
	console.log('='.repeat(60));

	if (failed > 0) {
		console.log('\nCác bước FAIL:');
		results.filter((r) => !r.passed).forEach((r) => console.log(`  ❌ ${r.name} — ${r.detail}`));
	}

	return failed === 0;
}

main()
	.then(async (passed) => {
		await cleanup();
		await db.sequelize.close();
		process.exit(passed ? 0 : 1);
	})
	.catch(async (error) => {
		console.error('\n❌ Test thất bại:', error);
		await cleanup();
		await db.sequelize.close().catch(() => {});
		process.exit(1);
	});
