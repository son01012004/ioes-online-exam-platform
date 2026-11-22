// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ExamRecord
 * @notice Luu so lieu thi truc tuyen va vi pham gian lan len blockchain.
 *
 * Nguyen tac:
 *  - Chi luu HASH (SHA-256 -> bytes32) cua ket qua/anh chup, khong luu du lieu that
 *    (diem so, cau tra loi, anh) truc tiep tren chain.
 *  - Moi phien thi chi duoc ghi nhat mot lan: ghi de se bi revert.
 *  - Hash ket qua duoc tinh deterministically tu hop du lieu chuan hoa,
 *    nen backend va contract deu tinh ra cung mot gia tri de doi soat.
 */
contract ExamRecord {
    // ---------------------------------------------------------------------
    // Kieu du lieu
    // ---------------------------------------------------------------------

    struct Violation {
        uint256 examId;
        address student;
        uint8 violationType; // 1: face_detection, 2: eye_tracking, 3: multiple_faces, ...
        uint8 severity; // 1: low, 2: medium, 3: high, 4: critical
        uint256 confidence; // 0 - 100
        uint256 timestamp;
        string description;
        string screenshotHash; // SHA-256 cua anh chup (khong luu anh)
    }

    struct ExamSession {
        uint256 examId;
        address student;
        uint256 startTime;
        uint256 endTime;
        bool isCompleted;
        uint256 totalViolations;
        uint256 criticalViolations;
        bool isFlagged;
        string examTitle;
        uint256 score;
        uint256 maxScore;
        uint256 timeSpent;
        bool isPassed;
        bytes32 resultHash;
    }

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    uint256 public sessionCount;
    uint256 public totalExams;
    uint256 private _totalViolations;
    uint256 public flaggedSessions;

    /// @dev sessionId => phien thi
    mapping(uint256 => ExamSession) private sessions;

    /// @dev sessionId => danh sach vi pham
    mapping(uint256 => Violation[]) private sessionViolations;

    /// @dev examId => danh sach sessionId cua bai thi do
    mapping(uint256 => uint256[]) private examSessions;

    /// @dev student => danh sach sessionId cua sinh vien do
    mapping(address => uint256[]) private studentSessions;

    /// @dev sessionId => co da ghi ket qua chua (chan ghi de trung lap)
    mapping(uint256 => bool) private sessionCompleted;

    /// @dev sessionId => loai vi pham da ghi cho session do (chan ghi de trung lap)
    mapping(uint256 => mapping(uint8 => bool)) private sessionViolationLogged;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event ExamResultRecorded(
        uint256 indexed examId,
        address indexed student,
        uint256 score,
        uint256 maxScore,
        bool isPassed,
        bytes32 resultHash
    );
    event CheatingViolationDetected(
        uint256 indexed examId,
        address indexed student,
        uint8 violationType,
        uint8 severity,
        uint256 confidence,
        string description
    );
    event ExamSessionStarted(
        uint256 indexed sessionId,
        uint256 indexed examId,
        address indexed student,
        uint256 startTime
    );
    event ExamSessionCompleted(
        uint256 indexed sessionId,
        uint256 indexed examId,
        address indexed student,
        bool isFlagged,
        uint256 totalViolations
    );

    // ---------------------------------------------------------------------
    // Modifier
    // ---------------------------------------------------------------------

    modifier sessionExists(uint256 _sessionId) {
        require(_sessionId > 0 && _sessionId <= sessionCount, "Session does not exist");
        _;
    }

    // ---------------------------------------------------------------------
    // Write functions
    // ---------------------------------------------------------------------

    /**
     * @dev Mo mot phien thi moi. Tra ve sessionId de dung cho cac lenh ghi vi pham.
     */
    function startExamSession(
        uint256 examId,
        address student,
        string memory examTitle
    ) external returns (uint256) {
        require(student != address(0), "Invalid student address");
        require(examId != 0, "Invalid exam id");

        sessionCount += 1;
        uint256 sessionId = sessionCount;

        sessions[sessionId] = ExamSession({
            examId: examId,
            student: student,
            startTime: block.timestamp,
            endTime: 0,
            isCompleted: false,
            totalViolations: 0,
            criticalViolations: 0,
            isFlagged: false,
            examTitle: examTitle,
            score: 0,
            maxScore: 0,
            timeSpent: 0,
            isPassed: false,
            resultHash: bytes32(0)
        });

        examSessions[examId].push(sessionId);
        studentSessions[student].push(sessionId);

        if (examSessions[examId].length == 1) {
            totalExams += 1;
        }

        emit ExamSessionStarted(sessionId, examId, student, block.timestamp);
        return sessionId;
    }

    /**
     * @dev Ghi nhat mot vi pham gian lan vao phien thi.
     * @param screenshotHash SHA-256 cua anh chup. Chi luu hash, khong luu anh.
     */
    function recordCheatingViolation(
        uint256 sessionId,
        uint8 violationType,
        uint8 severity,
        uint256 confidence,
        string memory description,
        string memory screenshotHash
    ) external sessionExists(sessionId) {
        ExamSession storage session = sessions[sessionId];

        require(session.isCompleted == false, "Session already completed");

        // Chan ghi de trung lap: cung mot loai vi pham chi ghi mot lan tren
        // cung mot phien thi. Cac loai khac nhau van ghi duoc binh thuong.
        require(
            !sessionViolationLogged[sessionId][violationType],
            "Violation of this type already recorded for this session"
        );

        sessionViolationLogged[sessionId][violationType] = true;

        sessionViolations[sessionId].push(
            Violation({
                examId: session.examId,
                student: session.student,
                violationType: violationType,
                severity: severity,
                confidence: confidence,
                timestamp: block.timestamp,
                description: description,
                screenshotHash: screenshotHash
            })
        );

        session.totalViolations += 1;
        if (severity >= 4) {
            session.criticalViolations += 1;
            session.isFlagged = true;
        }

        _totalViolations += 1;

        emit CheatingViolationDetected(
            session.examId,
            session.student,
            violationType,
            severity,
            confidence,
            description
        );
    }

    /**
     * @dev Hoan tat phien thi va ghi ket qua + hash kiem chung len chain.
     *
     * resultHash duoc tinh deterministically tu:
     *   keccak256(abi.encodePacked(examId, student, score, maxScore, timeSpent, totalViolations, criticalViolations))
     * Backend tinh cung công thuc de doi soat.
     */
    function completeExamSession(
        uint256 sessionId,
        uint256 score,
        uint256 maxScore,
        uint256 timeSpent,
        string memory examTitle
    ) external sessionExists(sessionId) {
        ExamSession storage session = sessions[sessionId];

        // Chan ghi de trung lap: mot phien chi co mot ket qua.
        require(!sessionCompleted[sessionId], "Session result already recorded");
        require(session.student != address(0), "Session has no student");

        sessionCompleted[sessionId] = true;

        session.isCompleted = true;
        session.endTime = block.timestamp;
        session.score = score;
        session.maxScore = maxScore;
        session.timeSpent = timeSpent;
        session.isPassed = maxScore > 0 && (score * 100) >= (maxScore * 50);
        session.examTitle = examTitle;

        bytes32 resultHash = computeResultHash(
            session.examId,
            session.student,
            score,
            maxScore,
            timeSpent,
            session.totalViolations,
            session.criticalViolations
        );
        session.resultHash = resultHash;

        if (session.isFlagged) {
            flaggedSessions += 1;
        }

        emit ExamSessionCompleted(
            sessionId,
            session.examId,
            session.student,
            session.isFlagged,
            session.totalViolations
        );
        emit ExamResultRecorded(
            session.examId,
            session.student,
            score,
            maxScore,
            session.isPassed,
            resultHash
        );
    }

    // ---------------------------------------------------------------------
    // Read-only functions
    // ---------------------------------------------------------------------

    /**
     * @dev Kiem tra bai thi co it nhat mot ket qua da duoc ghi hay chua.
     */
    function verifyExamResult(uint256 examId) external view returns (bool) {
        uint256 count = examSessions[examId].length;
        if (count == 0) {
            return false;
        }

        for (uint256 i = 0; i < count; i++) {
            if (sessionCompleted[examSessions[examId][i]]) {
                return true;
            }
        }
        return false;
    }

    function getExamSession(uint256 sessionId)
        external
        view
        sessionExists(sessionId)
        returns (
            uint256 examId,
            address student,
            uint256 startTime,
            uint256 endTime,
            bool isCompleted,
            uint256 totalViolations,
            uint256 criticalViolations,
            bool isFlagged
        )
    {
        ExamSession storage session = sessions[sessionId];
        return (
            session.examId,
            session.student,
            session.startTime,
            session.endTime,
            session.isCompleted,
            session.totalViolations,
            session.criticalViolations,
            session.isFlagged
        );
    }

    function getSessionViolations(uint256 sessionId)
        external
        view
        sessionExists(sessionId)
        returns (
            Violation[] memory
        )
    {
        return sessionViolations[sessionId];
    }

    function getStudentExamResults(address student) external view returns (uint256[] memory) {
        return studentSessions[student];
    }

    function getStatistics()
        external
        view
        returns (
            uint256 _totalExams,
            uint256 _totalViolations,
            uint256 _totalSessions,
            uint256 _flaggedSessions
        )
    {
        return (totalExams, _totalViolations, sessionCount, flaggedSessions);
    }

    /// @dev Tong so vi pham da ghi nhat tren toan he thong.
    function totalViolations() external view returns (uint256) {
        return _totalViolations;
    }

    // ---------------------------------------------------------------------
    // Bo tro doi soat
    // ---------------------------------------------------------------------

    /**
     * @dev Lay hash ket qua da ghi cua mot phien thi.
     */
    function getSessionResultHash(uint256 sessionId)
        external
        view
        sessionExists(sessionId)
        returns (bytes32)
    {
        return sessions[sessionId].resultHash;
    }

    /**
     * @dev Hash chuan hoa dung de doi soat: backend va contract dung chung
     *      cong thuc keccak256(abi.encodePacked(...)).
     */
    function computeResultHash(
        uint256 examId,
        address student,
        uint256 score,
        uint256 maxScore,
        uint256 timeSpent,
        uint256 violationCount,
        uint256 criticalCount
    ) public pure returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                examId,
                student,
                score,
                maxScore,
                timeSpent,
                violationCount,
                criticalCount
            )
        );
    }
}
