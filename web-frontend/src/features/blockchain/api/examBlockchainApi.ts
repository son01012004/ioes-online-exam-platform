/**
 * Exam Blockchain API
 *
 * Tra cuu bang chung on-chain cho ket qua bai thi:
 *   - GET /api/submissions/:submissionId/blockchain  -> thong tin + ket qua doi soat
 *   - GET /api/blockchain/status                      -> trang thai ket noi blockchain
 *
 * Backend (online_exam_service) giu ket noi contract, nen frontend khong
 * can MetaMask de xem trang thai va doi soat.
 */
import { onlineExamClient } from '@/foundation/api'

export interface BlockchainCheck {
	name: string
	passed: boolean
	detail: string
}

export interface BlockchainVerification {
	status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'NOT_RECORDED'
	verified: boolean
	message: string
	txHash: string | null
	resultHash: string | null
	currentResultHash?: string | null
	chainResultHash: string | null
	studentAddress?: string | null
	blockNumber?: number | null
	recordedAt?: string | null
	checks?: BlockchainCheck[]
}

export interface SubmissionBlockchainInfo extends BlockchainVerification {
	submissionId: string
	examId: string
	examTitle: string
	score: number
}

export interface BlockchainServiceStatus {
	enabled: boolean
	available: boolean
	error: string | null
	contractAddress: string | null
	rpcUrl: string | null
	network: string | null
}

/**
 * Lay bang chung on-chain + ket qua doi soat cho mot bai thi.
 */
export const getSubmissionBlockchain = async (
	submissionId: string
): Promise<SubmissionBlockchainInfo> => {
	const response = await onlineExamClient.get<{
		success: boolean
		data: SubmissionBlockchainInfo
	}>(`/submissions/${submissionId}/blockchain`)
	return response.data.data
}

/**
 * Trang thai ket noi blockchain cua backend.
 */
export const getBlockchainStatus = async (): Promise<BlockchainServiceStatus> => {
	const response = await onlineExamClient.get<{
		success: boolean
		data: BlockchainServiceStatus
	}>(`/blockchain/status`)
	return response.data.data
}
