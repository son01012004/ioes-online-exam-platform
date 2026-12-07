// file: src/models/question.model.js
// exam_db: questions table — shared with exam-service (Java)
// ERD: questions(id uuid PK, organization_id uuid FK,
//        type, content jsonb, difficulty, explanation, score, text,
//        created_at, updated_at)
module.exports = (sequelize, DataTypes) => {
  const Question = sequelize.define('Question', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Organization (cross-db: organization_db)
    organizationId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'organization_id'
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    content: {
      type: DataTypes.JSONB,
      allowNull: true, // Allow null - options stored in separate table
    },
    text: {
      type: DataTypes.STRING(2000),
      allowNull: true,
    },
    difficulty: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    // Mức độ nhận thức theo thang đo Bloom (REMEMBER / UNDERSTAND / APPLY / ANALYZE)
    cognitiveLevel: {
      type: DataTypes.STRING(20),
      allowNull: true,
      field: 'cognitive_level'
    },
    explanation: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    score: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: 'created_at'
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'updated_at'
    }
  }, {
    tableName: 'questions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });
  return Question;
};
