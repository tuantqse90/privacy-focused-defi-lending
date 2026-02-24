// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IPositionManager} from "./interfaces/IPositionManager.sol";
import {ILendingAdapter} from "./interfaces/ILendingAdapter.sol";

/// @title PrivacyVault
/// @notice Main entry point for the ZK privacy middleware. Users deposit, borrow, repay, withdraw,
///         and liquidate through this contract, which hides their identity, collateral amounts, and
///         loan positions using Zero-Knowledge proofs.
/// @dev Follows the UTXO model: every operation nullifies an old note and inserts a new one.
///      All external state-changing functions use ReentrancyGuard and Pausable modifiers.
///      Token transfers use SafeERC20 throughout. Checks-effects-interactions pattern is enforced.
contract PrivacyVault is ReentrancyGuard, Pausable, Ownable {
    using SafeERC20 for IERC20;

    // ──────────────────────────────────────────────────────────────────────────
    // Circuit ID Constants
    // ──────────────────────────────────────────────────────────────────────────

    uint256 public constant CIRCUIT_DEPOSIT = 0;
    uint256 public constant CIRCUIT_BORROW = 1;
    uint256 public constant CIRCUIT_REPAY = 2;
    uint256 public constant CIRCUIT_WITHDRAW = 3;
    uint256 public constant CIRCUIT_LIQUIDATE = 4;

    // ──────────────────────────────────────────────────────────────────────────
    // Public Input Index Constants
    // ──────────────────────────────────────────────────────────────────────────

    // Common indices (shared by borrow, repay, withdraw, liquidate)
    uint256 internal constant PI_MERKLE_ROOT = 0;
    uint256 internal constant PI_NULLIFIER = 1;
    uint256 internal constant PI_NEW_COMMITMENT = 2;

    // Borrow-specific: [3] = borrowAmount, [4] = recipientAddress, [5] = protocolId
    uint256 internal constant PI_BORROW_AMOUNT = 3;
    uint256 internal constant PI_BORROW_RECIPIENT = 4;
    uint256 internal constant PI_BORROW_PROTOCOL = 5;

    // Repay-specific: [3] = protocolId
    uint256 internal constant PI_REPAY_PROTOCOL = 3;

    // Withdraw-specific: [3] = withdrawAmount, [4] = recipientAddress, [5] = protocolId
    uint256 internal constant PI_WITHDRAW_AMOUNT = 3;
    uint256 internal constant PI_WITHDRAW_RECIPIENT = 4;
    uint256 internal constant PI_WITHDRAW_PROTOCOL = 5;

    // Liquidate-specific: [3] = liquidatedCollateral, [4] = liquidatedDebt,
    //                     [5] = protocolId, [6] = liquidatorAddress
    uint256 internal constant PI_LIQ_COLLATERAL = 3;
    uint256 internal constant PI_LIQ_DEBT = 4;
    uint256 internal constant PI_LIQ_PROTOCOL = 5;
    uint256 internal constant PI_LIQ_LIQUIDATOR = 6;
    uint256 internal constant PI_BORROW_ASSET = 6;
    uint256 internal constant PI_WITHDRAW_ASSET = 6;
    uint256 internal constant PI_LIQ_COLLATERAL_ASSET = 7;
    uint256 internal constant PI_LIQ_DEBT_ASSET = 8;

    /// @notice Maximum protocol fee in basis points (10%).
    uint256 public constant MAX_PROTOCOL_FEE_BPS = 1000;

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when a ZK proof fails verification.
    error InvalidProof();

    /// @notice Thrown when a nullifier has already been consumed.
    error NullifierAlreadyUsed();

    /// @notice Thrown when the provided Merkle root is not in the recent root history.
    error MerkleRootNotRecent();

    /// @notice Thrown when the referenced protocol adapter is not registered.
    error UnsupportedProtocol();

    /// @notice Thrown when the deposit amount is not an allowed denomination for the asset.
    error InvalidDenomination();

    /// @notice Thrown when a zero denomination amount is provided to setAllowedDenomination(s).
    error ZeroDenomination();

    /// @notice Thrown when an invalid encrypted data mode is provided.
    error InvalidMode();

    /// @notice Thrown when the protocol fee exceeds the maximum allowed (10%).
    error FeeTooHigh();

    /// @notice Thrown when the relayer fee encoded in the proof is insufficient.
    error InsufficientRelayerFee();

    /// @notice Thrown when an oracle price mismatch is detected.
    error OraclePriceMismatch();

    /// @notice Thrown when a caller lacks the required authorization.
    error Unauthorized();

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a new note commitment is inserted into the Merkle tree.
    /// @param commitment The note commitment hash.
    /// @param leafIndex The leaf index at which it was inserted.
    event NoteCreated(bytes32 indexed commitment, uint256 leafIndex);

    /// @notice Emitted when a note is consumed (nullified).
    /// @param nullifier The nullifier of the consumed note.
    event NoteNullified(bytes32 indexed nullifier);

    /// @notice Emitted on a successful private deposit.
    /// @param commitment The new note commitment.
    /// @param asset The deposited asset address.
    /// @param protocolId The lending protocol the deposit was routed to.
    event Deposit(bytes32 indexed commitment, address indexed asset, uint256 protocolId);

    /// @notice Emitted on a successful private borrow.
    /// @param nullifier The nullifier of the consumed note.
    /// @param newCommitment The new note commitment after borrowing.
    /// @param protocolId The lending protocol the borrow was executed on.
    event Borrow(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);

    /// @notice Emitted on a successful private repayment.
    /// @param nullifier The nullifier of the consumed note.
    /// @param newCommitment The new note commitment after repayment.
    /// @param protocolId The lending protocol the repay was executed on.
    event Repay(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);

    /// @notice Emitted on a successful private withdrawal.
    /// @param nullifier The nullifier of the consumed note.
    /// @param newCommitment The new note commitment (bytes32(0) for full withdrawal).
    /// @param protocolId The lending protocol the withdrawal was executed on.
    event Withdrawal(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);

    /// @notice Emitted on a successful private liquidation.
    /// @param nullifier The nullifier of the consumed (liquidated) note.
    /// @param newCommitment The residual note commitment after liquidation.
    /// @param protocolId The lending protocol the liquidation was executed on.
    event Liquidation(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);

    /// @notice Emitted when a new lending adapter is registered.
    /// @param protocolId The protocol identifier.
    /// @param adapter The adapter contract address.
    event AdapterRegistered(uint256 indexed protocolId, address adapter);

    /// @notice Emitted when a lending adapter is removed.
    /// @param protocolId The protocol identifier that was removed.
    event AdapterRemoved(uint256 indexed protocolId);

    /// @notice Emitted when encrypted note metadata is attached to a commitment.
    /// @param commitment The note commitment this encrypted data is associated with.
    /// @param encryptedData The ECIES-encrypted position metadata blob.
    event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData);

    /// @notice Emitted when only the hash of encrypted note data is stored on-chain.
    /// @param commitment The note commitment this hash is associated with.
    /// @param dataHash The keccak256 hash of the encrypted data blob.
    event EncryptedNoteDataHash(bytes32 indexed commitment, bytes32 dataHash);

    /// @notice Emitted when the encrypted data storage mode is updated.
    /// @param mode The new mode (0 = full on-chain, 1 = hash-only).
    event EncryptedDataModeUpdated(uint8 mode);

    /// @notice Emitted when a denomination is allowed or disallowed for an asset.
    /// @param asset The ERC-20 token address.
    /// @param amount The denomination amount.
    /// @param allowed Whether the denomination is now allowed or disallowed.
    event DenominationUpdated(address indexed asset, uint256 indexed amount, bool allowed);

    // ──────────────────────────────────────────────────────────────────────────
    // Immutables
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The ZK proof verifier contract.
    address public immutable zkVerifier;

    /// @notice The Merkle tree / nullifier position manager.
    IPositionManager public immutable positionManager;

    /// @notice The authorized relayer contract for gasless meta-transactions.
    address public immutable relayerContract;

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Mapping from protocol ID to its lending adapter.
    mapping(uint256 => ILendingAdapter) public adapters;

    /// @notice Number of registered adapters.
    uint256 public adapterCount;

    /// @notice Mapping of allowed deposit denominations per asset.
    /// @dev allowedDenominations[asset][amount] == true means the denomination is valid.
    mapping(address => mapping(uint256 => bool)) public allowedDenominations;

    /// @notice Count of deposits per asset per denomination, for anonymity set metrics.
    mapping(address => mapping(uint256 => uint256)) public depositCount;

    /// @notice Encrypted data storage mode: 0 = full on-chain (default), 1 = hash-only.
    uint8 public encryptedDataMode;

    /// @notice Protocol fee in basis points (1 bp = 0.01%).
    uint256 public protocolFeeBps;

    /// @notice Address that receives protocol fees.
    address public feeRecipient;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the PrivacyVault with its core dependencies.
    /// @param _zkVerifier Address of the ZKVerifier contract.
    /// @param _positionManager Address of the PositionManager contract.
    /// @param _relayerContract Address of the Relayer contract for gasless transactions.
    /// @param _owner Address of the contract owner.
    constructor(
        address _zkVerifier,
        address _positionManager,
        address _relayerContract,
        address _owner
    ) Ownable(_owner) {
        zkVerifier = _zkVerifier;
        positionManager = IPositionManager(_positionManager);
        relayerContract = _relayerContract;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deposits tokens into the privacy pool and creates a new note commitment.
    /// @dev Backward-compatible overload without encrypted data.
    function deposit(
        bytes32 commitment,
        uint256 amount,
        address asset,
        uint256 protocolId,
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeDeposit(commitment, amount, asset, protocolId, proof, publicInputs, "");
    }

    /// @notice Deposits tokens into the privacy pool with encrypted position metadata.
    /// @param commitment The note commitment to insert (hash of note data).
    /// @param amount The amount of tokens to deposit.
    /// @param asset The ERC-20 token to deposit.
    /// @param protocolId The lending protocol to supply into.
    /// @param proof The serialized deposit ZK proof.
    /// @param publicInputs The public inputs for the deposit circuit.
    /// @param encryptedData ECIES-encrypted position metadata for the liquidation bot.
    function deposit(
        bytes32 commitment,
        uint256 amount,
        address asset,
        uint256 protocolId,
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeDeposit(commitment, amount, asset, protocolId, proof, publicInputs, encryptedData);
    }

    /// @notice Borrows tokens from a lending protocol against a private position.
    /// @dev Backward-compatible overload without encrypted data.
    function borrow(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeBorrow(proof, publicInputs, "");
    }

    /// @notice Borrows tokens from a lending protocol with encrypted position metadata.
    /// @param proof The serialized borrow ZK proof.
    /// @param publicInputs The public inputs for the borrow circuit.
    /// @param encryptedData ECIES-encrypted position metadata for the liquidation bot.
    function borrow(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeBorrow(proof, publicInputs, encryptedData);
    }

    /// @notice Repays debt in a lending protocol for a private position.
    /// @dev Backward-compatible overload without encrypted data.
    function repay(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        uint256 repayAmount,
        address repayAsset
    ) external nonReentrant whenNotPaused {
        _executeRepay(proof, publicInputs, repayAmount, repayAsset, "");
    }

    /// @notice Repays debt with encrypted position metadata.
    /// @param proof The serialized repay ZK proof.
    /// @param publicInputs The public inputs for the repay circuit.
    /// @param repayAmount The amount of tokens to repay.
    /// @param repayAsset The ERC-20 token to repay with.
    /// @param encryptedData ECIES-encrypted position metadata for the liquidation bot.
    function repay(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        uint256 repayAmount,
        address repayAsset,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeRepay(proof, publicInputs, repayAmount, repayAsset, encryptedData);
    }

    /// @notice Withdraws tokens from a lending protocol for a private position.
    /// @dev Backward-compatible overload without encrypted data.
    function withdraw(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeWithdraw(proof, publicInputs, "");
    }

    /// @notice Withdraws tokens with encrypted position metadata.
    /// @param proof The serialized withdraw ZK proof.
    /// @param publicInputs The public inputs for the withdraw circuit.
    /// @param encryptedData ECIES-encrypted position metadata for the liquidation bot.
    function withdraw(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeWithdraw(proof, publicInputs, encryptedData);
    }

    /// @notice Liquidates an unhealthy private position.
    /// @dev Backward-compatible overload without encrypted data.
    function liquidate(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeLiquidate(proof, publicInputs, "");
    }

    /// @notice Liquidates an unhealthy position with encrypted residual note metadata.
    /// @param proof The serialized liquidate ZK proof.
    /// @param publicInputs The public inputs for the liquidate circuit.
    /// @param encryptedData ECIES-encrypted residual position metadata.
    function liquidate(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeLiquidate(proof, publicInputs, encryptedData);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Registers a lending protocol adapter.
    /// @dev Only callable by the contract owner. Overwrites any existing adapter for the given ID.
    /// @param protocolId The unique identifier for the lending protocol.
    /// @param adapter The address of the adapter contract implementing ILendingAdapter.
    function registerAdapter(uint256 protocolId, address adapter) external onlyOwner {
        adapters[protocolId] = ILendingAdapter(adapter);
        adapterCount++;
        emit AdapterRegistered(protocolId, adapter);
    }

    /// @notice Removes a previously registered lending protocol adapter.
    /// @param protocolId The unique identifier of the protocol adapter to remove.
    function removeAdapter(uint256 protocolId) external onlyOwner {
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        delete adapters[protocolId];
        adapterCount--;
        emit AdapterRemoved(protocolId);
    }

    /// @notice Sets whether a specific denomination is allowed for deposits of an asset.
    /// @dev Only callable by the contract owner. Fixed denominations enforce the anonymity set.
    /// @param asset The ERC-20 token address.
    /// @param amount The deposit denomination amount.
    /// @param allowed Whether this denomination is allowed (true) or disallowed (false).
    function setAllowedDenomination(address asset, uint256 amount, bool allowed) external onlyOwner {
        if (amount == 0) revert ZeroDenomination();
        allowedDenominations[asset][amount] = allowed;
        emit DenominationUpdated(asset, amount, allowed);
    }

    /// @notice Batch-sets whether multiple denominations are allowed for deposits of an asset.
    /// @dev Only callable by the contract owner.
    /// @param asset The ERC-20 token address.
    /// @param amounts Array of deposit denomination amounts.
    /// @param allowed Whether these denominations are allowed (true) or disallowed (false).
    function setAllowedDenominations(address asset, uint256[] calldata amounts, bool allowed) external onlyOwner {
        for (uint256 i = 0; i < amounts.length; i++) {
            if (amounts[i] == 0) revert ZeroDenomination();
            allowedDenominations[asset][amounts[i]] = allowed;
            emit DenominationUpdated(asset, amounts[i], allowed);
        }
    }

    /// @notice Configures the protocol fee and fee recipient.
    /// @dev Only callable by the contract owner.
    /// @param feeBps The fee in basis points (max 1000 = 10%).
    /// @param _feeRecipient The address that receives collected fees.
    function setProtocolFee(uint256 feeBps, address _feeRecipient) external onlyOwner {
        if (feeBps > MAX_PROTOCOL_FEE_BPS) revert FeeTooHigh();
        protocolFeeBps = feeBps;
        feeRecipient = _feeRecipient;
    }

    /// @notice Sets the encrypted data storage mode.
    /// @param _mode 0 = full on-chain (default), 1 = hash-only (off-chain blob).
    function setEncryptedDataMode(uint8 _mode) external onlyOwner {
        if (_mode > 1) revert InvalidMode();
        encryptedDataMode = _mode;
        emit EncryptedDataModeUpdated(_mode);
    }

    /// @notice Pauses all deposit, borrow, repay, withdraw, and liquidate operations.
    /// @dev Only callable by the contract owner. Emergency use only.
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Unpauses all operations.
    /// @dev Only callable by the contract owner.
    function unpause() external onlyOwner {
        _unpause();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Internal — Operation Implementations
    // ──────────────────────────────────────────────────────────────────────────

    function _executeDeposit(
        bytes32 commitment,
        uint256 amount,
        address asset,
        uint256 protocolId,
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes memory encryptedData
    ) internal {
        // Checks
        if (!allowedDenominations[asset][amount]) revert InvalidDenomination();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_DEPOSIT, proof, publicInputs)) revert InvalidProof();

        // Effects
        unchecked { depositCount[asset][amount]++; }
        uint256 leafIndex = positionManager.insertLeaf(commitment);

        // Interactions
        IERC20(asset).safeTransferFrom(msg.sender, address(this), amount);

        // Approve and supply to the lending protocol
        IERC20(asset).safeIncreaseAllowance(address(adapters[protocolId]), amount);
        adapters[protocolId].supply(asset, amount);

        emit NoteCreated(commitment, leafIndex);
        emit Deposit(commitment, asset, protocolId);
        _emitEncryptedData(commitment, encryptedData);
    }

    function _executeBorrow(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes memory encryptedData
    ) internal {
        // Decode public inputs
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 borrowAmount = uint256(publicInputs[PI_BORROW_AMOUNT]);
        address recipient = address(uint160(uint256(publicInputs[PI_BORROW_RECIPIENT])));
        uint256 protocolId = uint256(publicInputs[PI_BORROW_PROTOCOL]);
        address borrowAsset = address(uint160(uint256(publicInputs[PI_BORROW_ASSET])));

        // Checks
        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_BORROW, proof, publicInputs)) revert InvalidProof();

        // Effects
        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

        // Interactions
        adapters[protocolId].borrow(borrowAsset, borrowAmount, recipient);

        emit NoteNullified(nullifier);
        emit NoteCreated(newCommitment, leafIndex);
        emit Borrow(nullifier, newCommitment, protocolId);
        _emitEncryptedData(newCommitment, encryptedData);
    }

    function _executeRepay(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        uint256 repayAmount,
        address repayAsset,
        bytes memory encryptedData
    ) internal {
        // Decode public inputs
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 protocolId = uint256(publicInputs[PI_REPAY_PROTOCOL]);

        // Checks
        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_REPAY, proof, publicInputs)) revert InvalidProof();

        // Effects
        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

        // Interactions
        IERC20(repayAsset).safeTransferFrom(msg.sender, address(this), repayAmount);
        IERC20(repayAsset).safeIncreaseAllowance(address(adapters[protocolId]), repayAmount);
        adapters[protocolId].repay(repayAsset, repayAmount);

        emit NoteNullified(nullifier);
        emit NoteCreated(newCommitment, leafIndex);
        emit Repay(nullifier, newCommitment, protocolId);
        _emitEncryptedData(newCommitment, encryptedData);
    }

    function _executeWithdraw(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes memory encryptedData
    ) internal {
        // Decode public inputs
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 withdrawAmount = uint256(publicInputs[PI_WITHDRAW_AMOUNT]);
        address recipient = address(uint160(uint256(publicInputs[PI_WITHDRAW_RECIPIENT])));
        uint256 protocolId = uint256(publicInputs[PI_WITHDRAW_PROTOCOL]);
        address withdrawAsset = address(uint160(uint256(publicInputs[PI_WITHDRAW_ASSET])));

        // Checks
        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_WITHDRAW, proof, publicInputs)) revert InvalidProof();

        // Effects
        positionManager.markNullified(nullifier);

        // Insert new commitment only for partial withdrawals
        if (newCommitment != bytes32(0)) {
            uint256 leafIndex = positionManager.insertLeaf(newCommitment);
            emit NoteCreated(newCommitment, leafIndex);
        }

        // Interactions
        adapters[protocolId].withdraw(withdrawAsset, withdrawAmount, recipient);

        emit NoteNullified(nullifier);
        emit Withdrawal(nullifier, newCommitment, protocolId);
        if (newCommitment != bytes32(0)) {
            _emitEncryptedData(newCommitment, encryptedData);
        }
    }

    /// @dev Liquidation bonus transfer to `liquidator` is a known TODO — collateralSeized and
    ///      liquidatedCollateral are read but not yet routed. This will be implemented alongside
    ///      the multi-collateral feature (TODO-7).
    function _executeLiquidate(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes memory encryptedData
    ) internal {
        // Decode public inputs
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 liquidatedCollateral = uint256(publicInputs[PI_LIQ_COLLATERAL]);
        uint256 liquidatedDebt = uint256(publicInputs[PI_LIQ_DEBT]);
        uint256 protocolId = uint256(publicInputs[PI_LIQ_PROTOCOL]);
        address liquidator = address(uint160(uint256(publicInputs[PI_LIQ_LIQUIDATOR])));
        address collateralAsset = address(uint160(uint256(publicInputs[PI_LIQ_COLLATERAL_ASSET])));
        address debtAsset = address(uint160(uint256(publicInputs[PI_LIQ_DEBT_ASSET])));

        // Checks
        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_LIQUIDATE, proof, publicInputs)) revert InvalidProof();

        // Effects
        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

        // Interactions — execute liquidation on the lending protocol
        uint256 collateralSeized = adapters[protocolId].liquidate(
            collateralAsset,
            debtAsset,
            liquidatedDebt,
            address(this)
        );

        // TODO: Transfer liquidation bonus to `liquidator` once asset routing is finalized.
        collateralSeized;
        liquidatedCollateral;
        liquidator;

        emit NoteNullified(nullifier);
        emit NoteCreated(newCommitment, leafIndex);
        emit Liquidation(nullifier, newCommitment, protocolId);
        _emitEncryptedData(newCommitment, encryptedData);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Internal — Encrypted Data Emission
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emits encrypted note data using the configured storage mode.
    /// @dev In mode 0 (default), emits the full blob on-chain. In mode 1, emits only the keccak256 hash.
    function _emitEncryptedData(bytes32 commitment, bytes memory encryptedData) internal {
        if (encryptedData.length > 0) {
            if (encryptedDataMode == 0) {
                emit EncryptedNoteData(commitment, encryptedData);
            } else {
                emit EncryptedNoteDataHash(commitment, keccak256(encryptedData));
            }
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Internal — Proof Verification
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Verifies a ZK proof by calling the ZKVerifier contract.
    /// @dev Uses a regular CALL (not STATICCALL) so the ZKVerifier can emit events.
    function _verifyProof(
        uint256 circuitId,
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) internal returns (bool) {
        (bool success, bytes memory returnData) = zkVerifier.call(
            abi.encodeWithSignature(
                "verify(uint256,bytes,bytes32[])",
                circuitId,
                proof,
                publicInputs
            )
        );
        if (!success) revert InvalidProof();
        return abi.decode(returnData, (bool));
    }
}
