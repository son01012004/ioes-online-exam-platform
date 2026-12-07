const db = require('../models');
const config = require('../config');
const { web3, account: serviceAccount } = require('../config/web3');
const identityServiceClient = require('../clients/identityServiceClient');
const { AppException } = require('common-node-library');

const UserWallet = db.UserWallet;

const normalizePrivateKey = (privateKey) => {
  if (!privateKey) {
    throw new AppException('Thiếu private key', 400);
  }
  return privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
};

const ownerAccountsFromEnv = (() => {
  const keys = config.blockchain.ownerKeys || [];
  return keys.map((key) => {
    const normalized = normalizePrivateKey(key);
    const account = web3.eth.accounts.privateKeyToAccount(normalized);
    return {
      privateKey: normalized,
      privateKeyLower: normalized.toLowerCase(),
      address: account.address.toLowerCase(),
    };
  });
})();

const ensureOwnerKeysConfigured = () => {
  if (!ownerAccountsFromEnv.length) {
    throw new AppException('Chưa cấu hình OWNER_PRIVATE_KEYS trong môi trường để gán owner cho sinh viên', 500);
  }
};

const getUsedPrivateKeys = async () => {
  const existing = await UserWallet.findAll({
    attributes: ['privateKey'],
  });
  return new Set(
    existing
      .map((item) => normalizePrivateKey(item.privateKey).toLowerCase())
  );
};

const buildAssignment = (userWallet, userId) => {
  const normalized = normalizePrivateKey(userWallet.privateKey);
  const account = web3.eth.accounts.privateKeyToAccount(normalized);
  return {
    userId: userId.toString(),
    privateKey: normalized,
    address: account.address.toLowerCase(),
    existing: true,
    record: userWallet,
  };
};
const maskPrivateKey = (privateKey) => {
  const normalized = normalizePrivateKey(privateKey);
  return `${normalized.slice(0, 6)}****${normalized.slice(-4)}`;
};

const prepareOwnerAssignments = async (rawOwnerUserIds = []) => {
  ensureOwnerKeysConfigured();

  if (!Array.isArray(rawOwnerUserIds) || rawOwnerUserIds.length === 0) {
    throw new AppException('Danh sách owner (sinh viên) không hợp lệ', 400);
  }

  const uniqueUserIds = Array.from(
    new Set(
      rawOwnerUserIds
        .map((id) => id?.toString().trim())
        .filter((id) => id && id.length > 0)
    )
  );

  if (uniqueUserIds.length === 0) {
    throw new AppException('Danh sách owner (sinh viên) không hợp lệ', 400);
  }

  const serviceAccountAddress = serviceAccount.address.toLowerCase();
  const usedPrivateKeys = await getUsedPrivateKeys();
  const assignments = [];

  for (const userId of uniqueUserIds) {
    const existingWallet = await UserWallet.findOne({
      where: { userId },
    });

    if (existingWallet) {
      assignments.push(buildAssignment(existingWallet, userId));
      usedPrivateKeys.add(
        normalizePrivateKey(existingWallet.privateKey).toLowerCase()
      );
      continue;
    }

    const availableAccount = ownerAccountsFromEnv.find(
      (candidate) =>
        candidate.address !== serviceAccountAddress &&
        !usedPrivateKeys.has(candidate.privateKeyLower)
    );

    if (!availableAccount) {
      throw new AppException(
        'Không còn private key Ganache nào khả dụng để gán cho sinh viên. Vui lòng cập nhật OWNER_PRIVATE_KEYS.',
        400
      );
    }

    usedPrivateKeys.add(availableAccount.privateKeyLower);
    assignments.push({
      userId,
      privateKey: availableAccount.privateKey,
      address: availableAccount.address,
      existing: false,
      record: null,
    });
  }

  return assignments;
};

const persistOwnerAssignments = async (walletId, assignments = []) => {
  if (!walletId) {
    throw new AppException('walletId không hợp lệ khi lưu owner', 400);
  }

  for (const assignment of assignments) {
    const ownerUserId = assignment.userId;

    // Kiểm tra xem user đã là owner của ví này chưa
    const existingAssignment = await UserWallet.findOne({
      where: {
        userId: ownerUserId,
        walletId: walletId
      }
    });

    if (existingAssignment) {
      // User đã là owner của ví này rồi, bỏ qua
      console.log(`User ${ownerUserId} đã là owner của ví ${walletId}, bỏ qua`);
      continue;
    }

    // Tạo record mới cho ví này
    // assignment.privateKey đã được normalize và sẵn sàng dùng
    await UserWallet.create({
      userId: ownerUserId,
      walletId,
      privateKey: assignment.privateKey, // Đã được normalize trong prepareOwnerAssignments
      label: 'Multisig Owner',
    });

    if (assignment.existing) {
      console.log(`✓ User ${ownerUserId} tái sử dụng private key cho ví ${walletId}`);
    } else {
      console.log(`✓ User ${ownerUserId} được gán private key mới cho ví ${walletId}`);
    }
  }
};

const getOwnerDetailsForWallet = async (walletId, authHeader) => {
  if (!walletId) {
    return [];
  }

  try {
    const ownerMappings = await UserWallet.findAll({
      where: { walletId },
    });

    if (ownerMappings.length === 0) {
      return [];
    }

    const details = [];
    for (const mapping of ownerMappings) {
      try {
        const normalizedKey = normalizePrivateKey(mapping.privateKey);
        const account = web3.eth.accounts.privateKeyToAccount(normalizedKey);
        let identityData = null;
        
        // Chỉ gọi identity service nếu có authHeader
        if (authHeader) {
          try {
            const identityResponse = await identityServiceClient.getUserById(
              mapping.userId,
              authHeader
            );
            if (identityResponse && identityResponse.success && identityResponse.data) {
              identityData = identityResponse.data;
            }
          } catch (error) {
            console.warn(
              `[OWNER SERVICE] Không thể lấy thông tin user ${mapping.userId}:`,
              error.message
            );
            // Không throw error, chỉ log warning
          }
        }

        details.push({
          userId: mapping.userId.toString(),
          address: account.address.toLowerCase(),
          identity: identityData,
          privateKeyMasked: maskPrivateKey(mapping.privateKey),
        });
      } catch (error) {
        console.warn(
          `[OWNER SERVICE] Lỗi khi xử lý owner mapping ${mapping.id}:`,
          error.message
        );
        // Bỏ qua owner này và tiếp tục với owner khác
      }
    }

    return details;
  } catch (error) {
    console.error(
      `[OWNER SERVICE] Lỗi khi lấy owner details cho wallet ${walletId}:`,
      error.message
    );
    // Trả về mảng rỗng thay vì throw error
    return [];
  }
};

const getCredentialForUser = async (walletId, userId) => {
  if (!walletId || !userId) {
    throw new AppException('walletId hoặc userId không hợp lệ', 400);
  }

  const record = await UserWallet.findOne({
    where: {
      walletId,
      userId,
    },
  });

  if (!record) {
    throw new AppException('Bạn không phải owner của ví này', 403);
  }

  const normalized = normalizePrivateKey(record.privateKey);
  const account = web3.eth.accounts.privateKeyToAccount(normalized);

  return {
    walletId,
    userId: record.userId.toString(),
    address: account.address,
    privateKey: normalized,
  };
};

// Lấy private key của user cho một wallet cụ thể
const getUserPrivateKey = async (walletId, userId) => {
  if (!walletId || !userId) {
    return null;
  }

  const record = await UserWallet.findOne({
    where: {
      walletId,
      userId,
    },
  });

  if (!record) {
    return null; // User không có private key cho ví này
  }

  return normalizePrivateKey(record.privateKey);
};

module.exports = {
  prepareOwnerAssignments,
  persistOwnerAssignments,
  getOwnerDetailsForWallet,
  getCredentialForUser,
  getUserPrivateKey,
};


