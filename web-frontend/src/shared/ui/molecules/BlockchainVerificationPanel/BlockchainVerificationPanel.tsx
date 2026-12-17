/**
 * BlockchainVerificationPanel
 *
 * Hien thi bang chung on-chain cua mot bai thi:
 *   - Trang thai ghi nhat (PENDING / SUCCESS / FAILED / NOT_RECORDED)
 *   - TxHash, SHA-256 hash ho so, keccak256 hash tren chain
 *   - Nut "Doi soat" chay lai kiem tra tinh toan va doi chieu voi chain
 */
import React from 'react';
import {
	ShieldCheck,
	ShieldAlert,
	ShieldX,
	Loader2,
	Copy,
	Check,
	ExternalLink,
	RefreshCw,
	Link2,
} from 'lucide-react';
import { useBlockchainVerification } from '@/features/blockchain/hooks/useBlockchainVerification';
import styles from './BlockchainVerificationPanel.module.css';

interface Props {
	submissionId?: string;
}

const STATUS_META: Record<
	string,
	{ label: string; tone: 'success' | 'pending' | 'error' | 'muted'; icon: React.ElementType }
> = {
	SUCCESS: { label: 'Đã ghi nhận trên blockchain', tone: 'success', icon: ShieldCheck },
	PENDING: { label: 'Đang xử lý giao dịch', tone: 'pending', icon: ShieldAlert },
	FAILED: { label: 'Ghi nhận thất bại', tone: 'error', icon: ShieldX },
	NOT_RECORDED: { label: 'Chưa ghi nhận trên blockchain', tone: 'muted', icon: ShieldX },
};

function shortHash(hash: string | null | undefined, head = 10, tail = 8): string {
	if (!hash) return '—';
	if (hash.length <= head + tail + 1) return hash;
	return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export default function BlockchainVerificationPanel({ submissionId }: Props): JSX.Element | null {
	const { info, serviceStatus, loading, verifying, error, verify } =
		useBlockchainVerification(submissionId);
	const [copied, setCopied] = React.useState<string | null>(null);

	if (!submissionId) return null;

	const status = info?.status || 'NOT_RECORDED';
	const meta = STATUS_META[status] || STATUS_META.NOT_RECORDED;
	const StatusIcon = meta.icon;

	const handleCopy = (value: string | null, label: string) => {
		if (!value) return;
		navigator.clipboard
			?.writeText(value)
			.then(() => {
				setCopied(label);
				setTimeout(() => setCopied(null), 2000);
			})
			.catch(() => {});
	};

	const isLocalRpc =
		!!serviceStatus?.rpcUrl &&
		(serviceStatus.rpcUrl.includes('127.0.0.1') || serviceStatus.rpcUrl.includes('localhost'));
	const explorerUrl =
		!isLocalRpc && info?.txHash ? `https://polygonscan.com/tx/${info.txHash}` : null;

	return (
		<div className={styles.panel}>
			<div className={styles.header}>
				<div className={styles.headerLeft}>
					<StatusIcon size={20} className={`${styles.statusIcon} ${styles[meta.tone]}`} />
					<div>
						<h3 className={styles.title}>Bằng chứng Blockchain</h3>
						<p className={styles.subtitle}>{meta.label}</p>
					</div>
				</div>

				<button
					type="button"
					className={styles.verifyButton}
					onClick={verify}
					disabled={verifying || loading || status === 'NOT_RECORDED'}
				>
					{verifying ? (
						<Loader2 size={14} className={styles.spin} />
					) : (
						<RefreshCw size={14} />
					)}
					{verifying ? 'Đang đối soát...' : 'Đối soát'}
				</button>
			</div>

			{loading && <p className={styles.loadingText}>Đang tải thông tin blockchain...</p>}

			{error && (
				<div className={styles.errorBox}>
					<ShieldAlert size={16} />
					<span>{error}</span>
				</div>
			)}

			{serviceStatus && !serviceStatus.available && (
				<div className={styles.warningBox}>
					<ShieldAlert size={16} />
					<span>
						Blockchain chưa sẵn sàng: {serviceStatus.error || 'không xác định'}. Kết quả bài
						thi vẫn hiển thị bình thường.
					</span>
				</div>
			)}

			{info && status !== 'NOT_RECORDED' && (
				<>
					<div className={styles.grid}>
						<div className={styles.field}>
							<span className={styles.label}>TxHash</span>
							<div className={styles.valueRow}>
								<code className={styles.hash} title={info.txHash || ''}>
									{shortHash(info.txHash)}
								</code>
								{info.txHash && (
									<>
										<button
											type="button"
											className={styles.iconButton}
											onClick={() => handleCopy(info.txHash, 'tx')}
											title="Sao chép TxHash"
										>
											{copied === 'tx' ? (
												<Check size={14} className={styles.copied} />
											) : (
												<Copy size={14} />
											)}
										</button>
										{explorerUrl && (
											<a
												href={explorerUrl}
												target="_blank"
												rel="noopener noreferrer"
												className={styles.iconButton}
												title="Xem trên trình duyệt blockchain"
											>
												<ExternalLink size={14} />
											</a>
										)}
									</>
								)}
							</div>
						</div>

						<div className={styles.field}>
							<span className={styles.label}>Hash hồ sơ gốc (SHA-256, đã ghi)</span>
							<div className={styles.valueRow}>
								<code className={styles.hash} title={info.resultHash || ''}>
									{shortHash(info.resultHash)}
								</code>
								{info.resultHash && (
									<button
										type="button"
										className={styles.iconButton}
										onClick={() => handleCopy(info.resultHash, 'result')}
										title="Sao chép hash"
									>
										{copied === 'result' ? (
											<Check size={14} className={styles.copied} />
										) : (
											<Copy size={14} />
										)}
									</button>
								)}
							</div>
						</div>

						{info.currentResultHash && (
							<div className={styles.field}>
								<span className={styles.label}>
									Hash tính lại từ dữ liệu hiện tại (SHA-256)
									{info.currentResultHash === info.resultHash
										? ' — khớp hash gốc'
										: ' — KHÔNG khớp hash gốc'}
								</span>
								<div className={styles.valueRow}>
									<code className={styles.hash} title={info.currentResultHash}>
										{shortHash(info.currentResultHash)}
									</code>
								</div>
							</div>
						)}

						<div className={styles.field}>
							<span className={styles.label}>Hash trên chain (keccak256)</span>
							<div className={styles.valueRow}>
								<code className={styles.hash} title={info.chainResultHash || ''}>
									{shortHash(info.chainResultHash)}
								</code>
								{info.chainResultHash && (
									<button
										type="button"
										className={styles.iconButton}
										onClick={() => handleCopy(info.chainResultHash, 'chain')}
										title="Sao chép hash"
									>
										{copied === 'chain' ? (
											<Check size={14} className={styles.copied} />
										) : (
											<Copy size={14} />
										)}
									</button>
								)}
							</div>
						</div>

						{info.blockNumber != null && (
							<div className={styles.field}>
								<span className={styles.label}>Block</span>
								<span className={styles.plainValue}>#{info.blockNumber}</span>
							</div>
						)}
					</div>

					{info.checks && info.checks.length > 0 && (
						<div className={styles.checks}>
							<div className={styles.checksHeader}>
								<Link2 size={14} />
								<span>Kết quả đối soát</span>
							</div>
							<ul className={styles.checksList}>
								{info.checks.map((check) => (
									<li key={check.name} className={styles.checkItem}>
										<span
											className={`${styles.checkDot} ${
												check.passed ? styles.checkPass : styles.checkFail
											}`}
										/>
										<div className={styles.checkBody}>
											<span className={styles.checkName}>{check.name}</span>
											<span className={styles.checkDetail}>{check.detail}</span>
										</div>
									</li>
								))}
							</ul>
						</div>
					)}

					{info.verified && (
						<div className={styles.verifiedBox}>
							<ShieldCheck size={16} />
							<span>{info.message}</span>
						</div>
					)}
				</>
			)}
		</div>
	);
}
