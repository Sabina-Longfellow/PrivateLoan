// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, euint64, euint256, ebool, externalEuint32, externalEuint64, externalEuint256} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * PrivateLoan — On-chain loan notes with FHE-encrypted sensitive fields
 *
 * Design goals (aligned with Zama template):
 * - Store sensitive values fully homomorphically encrypted using euint types
 * - Return encrypted handles from getters (front-end decrypts via Relayer SDK)
 * - Accept encrypted inputs + inputProof; convert using FHE.fromExternal
 * - Grant decryption rights with FHE.allow / FHE.allowThis only to relevant users
 * - Avoid revealing cleartext on-chain
 */
contract PrivateLoan is SepoliaConfig {
    enum LoanStatus {
        Pending, // borrower created; awaiting lender signature
        Active,  // both signed
        Repaid,  // repaid and confirmed
        Overdue  // overdue flag set by borrower or lender
    }

    struct Loan {
        address borrower;
        address lender;
        // Encrypted principal amount (in smallest units, e.g. wei or cents)
        euint64 principal;
        // Encrypted APR (basis points, e.g., 500 => 5.00%)
        euint32 aprBps;
        // Encrypted due date timestamp (seconds since epoch stored as euint64)
        euint64 dueDate;
        // Encrypted accrued or paid amount tracking (optional aggregation)
        euint64 paidAmount;
        // Plain: createdAt and status can remain clear (non-sensitive metadata)
        uint64 createdAt;
        LoanStatus status;
        // Signatures flags (clear):
        bool borrowerSigned;
        bool lenderSigned;
    }

    // Loan storage
    Loan[] private _loans;
    // Mapping for user-owned indices for convenience
    mapping(address => uint256[]) private _loansByBorrower;
    mapping(address => uint256[]) private _loansByLender;

    event LoanCreated(uint256 indexed loanId, address indexed borrower);
    event LoanSignedByLender(uint256 indexed loanId, address indexed lender);
    event LoanActivated(uint256 indexed loanId);
    event LoanMarkedRepaid(uint256 indexed loanId);
    event LoanMarkedOverdue(uint256 indexed loanId);
    event LoanPaymentRecorded(uint256 indexed loanId);

    modifier onlyBorrower(uint256 loanId) {
        require(_exists(loanId), "Invalid loanId");
        require(_loans[loanId].borrower == msg.sender, "Not borrower");
        _;
    }

    modifier onlyParty(uint256 loanId) {
        require(_exists(loanId), "Invalid loanId");
        Loan storage ln = _loans[loanId];
        require(msg.sender == ln.borrower || msg.sender == ln.lender, "Not party");
        _;
    }

    function _exists(uint256 loanId) internal view returns (bool) {
        return loanId < _loans.length;
    }

    /**
     * Create a new loan (borrower call)
     * - principal, aprBps, dueDate as encrypted inputs
     * - lender decided later by signature step
     * - borrower gets read rights to encrypted fields
     */
    function createLoan(
        externalEuint64 externalPrincipal,
        externalEuint32 externalAprBps,
        externalEuint64 externalDueDate,
        bytes calldata inputProof
    ) external returns (uint256 loanId) {
        euint64 principal = FHE.fromExternal(externalPrincipal, inputProof);
        euint32 aprBps = FHE.fromExternal(externalAprBps, inputProof);
        euint64 dueDate = FHE.fromExternal(externalDueDate, inputProof);

        Loan memory ln;
        ln.borrower = msg.sender;
        ln.lender = address(0);
        ln.principal = principal;
        ln.aprBps = aprBps;
        ln.dueDate = dueDate;
        ln.paidAmount = FHE.asEuint64(0);
        ln.createdAt = uint64(block.timestamp);
        ln.status = LoanStatus.Pending;
        ln.borrowerSigned = true; // borrower authored
        ln.lenderSigned = false;

        _loans.push(ln);
        loanId = _loans.length - 1;

        _loansByBorrower[msg.sender].push(loanId);

        // Allow borrower to decrypt encrypted fields
        FHE.allowThis(_loans[loanId].principal);
        FHE.allowThis(_loans[loanId].aprBps);
        FHE.allowThis(_loans[loanId].dueDate);
        FHE.allowThis(_loans[loanId].paidAmount);
        FHE.allow(_loans[loanId].principal, msg.sender);
        FHE.allow(_loans[loanId].aprBps, msg.sender);
        FHE.allow(_loans[loanId].dueDate, msg.sender);
        FHE.allow(_loans[loanId].paidAmount, msg.sender);

        emit LoanCreated(loanId, msg.sender);
    }

    /**
     * Create a new loan and set lender immediately.
     * - Grants read rights to both borrower (msg.sender) and the specified lender
     */
    function createLoanWithLender(
        externalEuint64 externalPrincipal,
        externalEuint32 externalAprBps,
        externalEuint64 externalDueDate,
        address lender,
        bytes calldata inputProof
    ) external returns (uint256 loanId) {
        require(lender != address(0), "Invalid lender");

        euint64 principal = FHE.fromExternal(externalPrincipal, inputProof);
        euint32 aprBps = FHE.fromExternal(externalAprBps, inputProof);
        euint64 dueDate = FHE.fromExternal(externalDueDate, inputProof);

        Loan memory ln;
        ln.borrower = msg.sender;
        ln.lender = lender;
        ln.principal = principal;
        ln.aprBps = aprBps;
        ln.dueDate = dueDate;
        ln.paidAmount = FHE.asEuint64(0);
        ln.createdAt = uint64(block.timestamp);
        ln.status = LoanStatus.Pending;
        ln.borrowerSigned = true;
        ln.lenderSigned = false;

        _loans.push(ln);
        loanId = _loans.length - 1;

        _loansByBorrower[msg.sender].push(loanId);
        _loansByLender[lender].push(loanId);

        // Allow both parties to decrypt encrypted fields
        FHE.allowThis(_loans[loanId].principal);
        FHE.allowThis(_loans[loanId].aprBps);
        FHE.allowThis(_loans[loanId].dueDate);
        FHE.allowThis(_loans[loanId].paidAmount);
        FHE.allow(_loans[loanId].principal, msg.sender);
        FHE.allow(_loans[loanId].aprBps, msg.sender);
        FHE.allow(_loans[loanId].dueDate, msg.sender);
        FHE.allow(_loans[loanId].paidAmount, msg.sender);
        FHE.allow(_loans[loanId].principal, lender);
        FHE.allow(_loans[loanId].aprBps, lender);
        FHE.allow(_loans[loanId].dueDate, lender);
        FHE.allow(_loans[loanId].paidAmount, lender);

        emit LoanCreated(loanId, msg.sender);
    }

    /**
     * Lender signs and sets themselves as the lender for this loan.
     * Grants lender read rights on encrypted fields.
     */
    function lenderSign(uint256 loanId) external {
        require(_exists(loanId), "Invalid loanId");
        Loan storage ln = _loans[loanId];
        require(ln.status == LoanStatus.Pending, "Not pending");
        require(ln.lenderSigned == false, "Already signed");
        require(ln.lender == address(0) || ln.lender == msg.sender, "Lender mismatch");

        ln.lender = msg.sender;
        ln.lenderSigned = true;

        // Grant read rights
        FHE.allow(ln.principal, msg.sender);
        FHE.allow(ln.aprBps, msg.sender);
        FHE.allow(ln.dueDate, msg.sender);
        FHE.allow(ln.paidAmount, msg.sender);

        emit LoanSignedByLender(loanId, msg.sender);

        if (ln.borrowerSigned && ln.lenderSigned) {
            ln.status = LoanStatus.Active;
            emit LoanActivated(loanId);
        }
    }

    /**
     * Record a partial payment (either party can submit). The amount is encrypted.
     * The function adds encrypted paidAmount += amount, preserves privacy.
     */
    function recordPayment(
        uint256 loanId,
        externalEuint64 externalAmount,
        bytes calldata inputProof
    ) external onlyParty(loanId) {
        Loan storage ln = _loans[loanId];
        require(ln.status == LoanStatus.Active, "Not active");
        euint64 amount = FHE.fromExternal(externalAmount, inputProof);

        ln.paidAmount = FHE.add(ln.paidAmount, amount);

        // Re-allow both parties on the updated encrypted field
        FHE.allowThis(ln.paidAmount);
        FHE.allow(ln.paidAmount, ln.borrower);
        FHE.allow(ln.paidAmount, ln.lender);

        emit LoanPaymentRecorded(loanId);
    }

    /**
     * Mark as repaid (both parties can call). This does not reveal values; front-end can verify off-chain.
     */
    function markRepaid(uint256 loanId) external onlyParty(loanId) {
        Loan storage ln = _loans[loanId];
        require(ln.status == LoanStatus.Active, "Not active");
        ln.status = LoanStatus.Repaid;
        emit LoanMarkedRepaid(loanId);
    }

    /**
     * Mark as overdue (either party). This is a clear flag; data remains encrypted.
     */
    function markOverdue(uint256 loanId) external onlyParty(loanId) {
        Loan storage ln = _loans[loanId];
        require(ln.status == LoanStatus.Active, "Not active");
        ln.status = LoanStatus.Overdue;
        emit LoanMarkedOverdue(loanId);
    }

    // =====================
    //        GETTERS
    // =====================

    function loansCount() external view returns (uint256) {
        return _loans.length;
    }

    function getLoan(uint256 loanId)
        external
        view
        returns (
            address borrower,
            address lender,
            euint64 principal,
            euint32 aprBps,
            euint64 dueDate,
            euint64 paidAmount,
            uint64 createdAt,
            LoanStatus status,
            bool borrowerSigned,
            bool lenderSigned
        )
    {
        require(_exists(loanId), "Invalid loanId");
        Loan storage ln = _loans[loanId];
        return (
            ln.borrower,
            ln.lender,
            ln.principal,
            ln.aprBps,
            ln.dueDate,
            ln.paidAmount,
            ln.createdAt,
            ln.status,
            ln.borrowerSigned,
            ln.lenderSigned
        );
    }

    function getBorrowerLoans(address borrower) external view returns (uint256[] memory) {
        return _loansByBorrower[borrower];
    }

    function getLenderLoans(address lender) external view returns (uint256[] memory) {
        return _loansByLender[lender];
    }
}


