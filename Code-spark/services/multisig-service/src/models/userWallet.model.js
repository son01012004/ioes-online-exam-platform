// file: src/models/userWallet.model.js
// crypto_db: user_wallets table
// ERD: user_wallets(id uuid PK, user_id uuid, wallet_id uuid -> multisig_wallets.id,
//         private_key, label, created_at, updated_at)
// Lưu mapping owner của ví multisig: user nào sở hữu private key của ví nào.

module.exports = (sequelize, DataTypes) => {
    const UserWallet = sequelize.define('UserWallet', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        userId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: 'user_id'
        },
        walletId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: 'wallet_id'
        },
        privateKey: {
            type: DataTypes.STRING(255),
            allowNull: false,
            field: 'private_key'
        },
        label: {
            type: DataTypes.STRING(255),
            allowNull: true,
        },
    }, {
        tableName: 'user_wallets',
        timestamps: true,
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        underscored: true,
    });

    return UserWallet;
};
