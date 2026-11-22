// Exam API barrel export
// Consumers should import specific functions directly from submodules when needed
export * from './examApi';
export { default as examApi } from './examApi';
export { default as onlineExamApi } from './onlineExamApi';
export {
	startQuiz,
	submitQuiz,
	getQuizDetails,
	getSubmissionStatus,
	getQuizResult,
	getCourseQuizzes,
	getMyCourseSubmissions,
	getAllQuizzes,
	getMyAllSubmissions,
	getActiveProctoredStudents,
} from './onlineExamApi';
export type {
	Quiz,
	QuizOption,
	QuizSubmission,
	SubmitAnswer,
	SubmitQuizRequest,
	StartQuizResponse,
	SubmitQuizResponse,
	ActiveProctoredStudent,
} from './onlineExamApi';
export { examService } from './examService';
