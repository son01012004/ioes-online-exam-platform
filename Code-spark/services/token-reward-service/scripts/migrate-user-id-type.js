// scripts/migrate-user-id-type.js
// Migration: chuyển cột `id` của cm_users và cm_rewards sang UUID.
//
// Lý do: model Sequelize khai id là UUID (khớp với userId của identity-service),
// nhưng bảng trong DB lại được tạo từ model cũ nên cột là bigint.
// Khi truyền UUID vào truy vấn, PostgreSQL báo:
//   invalid input syntax for type bigint: "577a8539-bb19-4efa-a746-118b6e23c0d3"
const { Sequelize } = require('sequelize');
const config = require('../src/config/db.js').development;

const UUID_TABLES = ['cm_users', 'cm_rewards'];

async function tableExists(sequelize, tableName) {
    const [rows] = await sequelize.query(
        `SELECT 1 FROM information_schema.tables WHERE table_name = '${tableName}' AND table_schema = 'public' LIMIT 1`
    );
    return rows.length > 0;
}

async function columnType(sequelize, tableName, columnName) {
    const [rows] = await sequelize.query(
        `SELECT data_type FROM information_schema.columns
         WHERE table_name = '${tableName}' AND column_name = '${columnName}' AND table_schema = 'public'`
    );
    return rows.length > 0 ? rows[0].data_type : null;
}

async function migrateTable(sequelize, tableName) {
    if (!(await tableExists(sequelize, tableName))) {
        console.log(`Bang ${tableName} khong ton tai, bo qua.`);
        return;
    }

    const type = await columnType(sequelize, tableName, 'id');
    if (type === 'uuid') {
        console.log(`Bang ${tableName}.id da la UUID, khong can migrate.`);
        return;
    }
    if (type !== 'bigint' && type !== 'integer') {
        console.log(`Bang ${tableName}.id dang la ${type}, khong xu ly.`);
        return;
    }

    console.log(`Dang migrate ${tableName}.id: ${type} -> uuid`);
    await sequelize.query(`ALTER TABLE ${tableName} DROP CONSTRAINT IF EXISTS ${tableName}_pkey`);
    await sequelize.query(`ALTER TABLE ${tableName} ALTER COLUMN id DROP DEFAULT`);
    await sequelize.query(`ALTER TABLE ${tableName} ALTER COLUMN id TYPE uuid USING gen_random_uuid()`);
    await sequelize.query(`ALTER TABLE ${tableName} ALTER COLUMN id SET DEFAULT gen_random_uuid()`);
    await sequelize.query(`ALTER TABLE ${tableName} ADD PRIMARY KEY (id)`);
    console.log(`Migrate ${tableName}.id hoan tat.`);
}

async function migrate(sequelize) {
    console.log('Bat dau migrate id cua cm_users / cm_rewards sang UUID...');
    for (const table of UUID_TABLES) {
        await migrateTable(sequelize, table);
    }
    console.log('Migrate id type hoan tat!');
}

if (require.main === module) {
    const sequelize = new Sequelize(config.database, config.username, config.password, {
        host: config.host,
        port: config.port,
        dialect: config.dialect,
        logging: config.logging || false
    });

    migrate(sequelize)
        .then(async () => {
            await sequelize.close();
            process.exit(0);
        })
        .catch(async (error) => {
            console.error('Migration failed:', error);
            await sequelize.close();
            process.exit(1);
        });
}

module.exports = { migrate };
