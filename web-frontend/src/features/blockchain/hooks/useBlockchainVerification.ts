/**
 * useBlockchainVerification
 *
 * Hook tra cuu bang chung on-chain cho mot bai thi va chay kiem tra doi soat.
 *
 * Luong:
 *   1. Tai thong tin on-chain tu backend (khong can MetaMask).
 *   2. Khi nguoi dung bam "Doi soat", goi backend de tinh lai hash va so sanh
 *      voi du lieu ghi tren chain.
 *   3. Neu MetaMask + contract dang cung mang, doc them chi tiet phien thi
 *      truc tiep tren chain de hien thi them (khong bat buoc).
 */
import { useCallback, useEffect, useState } from 'react'
import {
	getBlockchainStatus,
	getSubmissionBlockchain,
	type BlockchainServiceStatus,
	type SubmissionBlockchainInfo,
} from '../api/examBlockchainApi'
import {
	getExamRecordContractReadOnly,
	isExamRecordConfigured,
} from '../services/examRecordService'

interface UseBlockchainVerificationResult {
	info: SubmissionBlockchainInfo | null
	serviceStatus: BlockchainServiceStatus | null
	loading: boolean
	verifying: boolean
	error: string | null
	verify: () => Promise<void>
	reload: () => Promise<void>
}

export function useBlockchainVerification(
	submissionId: string | undefined
): UseBlockchainVerificationResult {
	const [info, setInfo] = useState<SubmissionBlockchainInfo | null>(null)
	const [serviceStatus, setServiceStatus] = useState<BlockchainServiceStatus | null>(null)
	const [loading, setLoading] = useState(false)
	const [verifying, setVerifying] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const load = useCallback(async () => {
		if (!submissionId) return

		setLoading(true)
		setError(null)
		try {
			const [submissionInfo, status] = await Promise.all([
				getSubmissionBlockchain(submissionId),
				getBlockchainStatus().catch(() => null),
			])
			setInfo(submissionInfo)
			setServiceStatus(status)
		} catch (err: any) {
			setError(
				err?.response?.data?.message ||
				err?.message ||
				'Khong the tai thong tin blockchain'
			)
		} finally {
			setLoading(false)
		}
	}, [submissionId])

	useEffect(() => {
		load()
	}, [load])

	/**
	 * Chay lai kiem tra doi soat.
	 * Neu MetaMask san sang va cung mang voi contract, doc them du lieu truc tiep
	 * tren chain de doi chieu voi ket qua tu backend.
	 */
	const verify = useCallback(async () => {
		if (!submissionId) return

		setVerifying(true)
		setError(null)
		try {
			const submissionInfo = await getSubmissionBlockchain(submissionId)
			setInfo(submissionInfo)

			// Doc them tu chain truc tiep neu co MetaMask + contract.
			if (
				isExamRecordConfigured() &&
				typeof window !== 'undefined' &&
				(window as any).ethereum
			) {
				try {
					const contract = getExamRecordContractReadOnly()
					const chainExamId = submissionInfo.examId
					const hasResult = await contract.verifyExamResult(chainExamId)
					console.log(
						'[BLOCKCHAIN] verifyExamResult tren chain:',
						hasResult,
						'(examId chuon hoa theo backend)'
					)
				} catch (chainError) {
					// MetaMask khong ket noi / sai mang -> bo qua, van hien thi ket qua tu backend.
					console.warn(
						'[BLOCKCHAIN] Khong doc duoc du lieu truc tiep tren chain:',
						chainError
					)
				}
			}
		} catch (err: any) {
			setError(
				err?.response?.data?.message ||
				err?.message ||
				'Khong the doi soat ket qua'
			)
		} finally {
			setVerifying(false)
		}
	}, [submissionId])

	return {
		info,
		serviceStatus,
		loading,
		verifying,
		error,
		verify,
		reload: load,
	}
}
