// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {IPositionManager} from "./interfaces/IPositionManager.sol";
import {ILendingAdapter} from "./interfaces/ILendingAdapter.sol";

/// @title PrivacyVaultUpgradeable
/// @notice UUPS-upgradeable version of PrivacyVault. Main entry point for the ZK privacy middleware.
/// @dev Uses ERC-7201 namespaced storage (via OZ Upgradeable bases) for proxy safety.
///      All external state-changing functions use ReentrancyGuard and Pausable modifiers.
contract PrivacyVaultUpgradeable is
    Initializable,
    ReentrancyGuard,
    PausableUpgradeable,
    OwnableUpgradeable,
    UUPSUpgradeable
{
    using SafeERC20 for IERC20;

    // ──────────────────────────────────────────────────────────────────────────
    // Circuit ID Constants
    // ──────────────────────────────────────────────────────────────────────────

    uint256 public constant CIRCUIT_DEPOSIT = 0;
    uint256 public constant CIRCUIT_BORROW = 1;
    uint256 public constant CIRCUIT_REPAY = 2;
    uint256 public constant CIRCUIT_WITHDRAW = 3;
    uint256 public constant CIRCUIT_LIQUIDATE = 4;

    /// @notice Maximum protocol fee in basis points (10%).
    uint256 public constant MAX_PROTOCOL_FEE_BPS = 1000;

    // ──────────────────────────────────────────────────────────────────────────
    // Public Input Index Constants
    // ──────────────────────────────────────────────────────────────────────────

    uint256 internal constant PI_MERKLE_ROOT = 0;
    uint256 internal constant PI_NULLIFIER = 1;
    uint256 internal constant PI_NEW_COMMITMENT = 2;

    uint256 internal constant PI_BORROW_AMOUNT = 3;
    uint256 internal constant PI_BORROW_RECIPIENT = 4;
    uint256 internal constant PI_BORROW_PROTOCOL = 5;

    uint256 internal constant PI_REPAY_PROTOCOL = 3;

    uint256 internal constant PI_WITHDRAW_AMOUNT = 3;
    uint256 internal constant PI_WITHDRAW_RECIPIENT = 4;
    uint256 internal constant PI_WITHDRAW_PROTOCOL = 5;

    uint256 internal constant PI_LIQ_COLLATERAL = 3;
    uint256 internal constant PI_LIQ_DEBT = 4;
    uint256 internal constant PI_LIQ_PROTOCOL = 5;
    uint256 internal constant PI_LIQ_LIQUIDATOR = 6;
    uint256 internal constant PI_BORROW_ASSET = 6;
    uint256 internal constant PI_WITHDRAW_ASSET = 6;
    uint256 internal constant PI_LIQ_COLLATERAL_ASSET = 7;
    uint256 internal constant PI_LIQ_DEBT_ASSET = 8;

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    error InvalidProof();
    error NullifierAlreadyUsed();
    error MerkleRootNotRecent();
    error UnsupportedProtocol();
    error InvalidDenomination();
    error ZeroDenomination();
    error InvalidMode();
    error FeeTooHigh();
    error InsufficientRelayerFee();
    error OraclePriceMismatch();
    error Unauthorized();
    error OnlyPauseGuardianOrOwner();

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    event NoteCreated(bytes32 indexed commitment, uint256 leafIndex);
    event NoteNullified(bytes32 indexed nullifier);
    event Deposit(bytes32 indexed commitment, address indexed asset, uint256 protocolId);
    event Borrow(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Repay(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Withdrawal(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event Liquidation(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);
    event AdapterRegistered(uint256 indexed protocolId, address adapter);
    event AdapterRemoved(uint256 indexed protocolId);
    event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData);
    event EncryptedNoteDataHash(bytes32 indexed commitment, bytes32 dataHash);
    event EncryptedDataModeUpdated(uint8 mode);
    event DenominationUpdated(address indexed asset, uint256 indexed amount, bool allowed);

    // ──────────────────────────────────────────────────────────────────────────
    // Storage (proxy-safe — no immutables)
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Mapping from protocol ID to its lending adapter.
    mapping(uint256 => ILendingAdapter) public adapters;

    /// @notice Number of registered adapters.
    uint256 public adapterCount;

    /// @notice Mapping of allowed deposit denominations per asset.
    mapping(address => mapping(uint256 => bool)) public allowedDenominations;

    /// @notice Protocol fee in basis points (1 bp = 0.01%).
    uint256 public protocolFeeBps;

    /// @notice Address that receives protocol fees.
    address public feeRecipient;

    /// @notice The ZK proof verifier contract.
    address public zkVerifier;

    /// @notice The Merkle tree / nullifier position manager.
    IPositionManager public positionManager;

    /// @notice The authorized relayer contract for gasless meta-transactions.
    address public relayerContract;

    /// @notice Address that can pause the contract without timelock.
    address public pauseGuardian;

    /// @notice Count of deposits per asset per denomination, for anonymity set metrics.
    mapping(address => mapping(uint256 => uint256)) public depositCount;

    /// @notice Encrypted data storage mode: 0 = full on-chain (default), 1 = hash-only.
    uint8 public encryptedDataMode;

    /// @dev Storage gap for future upgrades. Slots 0-10 used (11 vars) + 44 gap = 55 total.
    ///      Reserve: adapters(0), adapterCount(1), allowedDenominations(2), protocolFeeBps(3),
    ///      feeRecipient(4), zkVerifier(5), positionManager(6), relayerContract(7),
    ///      pauseGuardian(8), depositCount(9), encryptedDataMode(10).
    uint256[44] private __gap;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor (disables initializers on implementation)
    // ──────────────────────────────────────────────────────────────────────────

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Initializer
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Initializes the proxy with core dependencies.
    /// @param _zkVerifier Address of the ZKVerifier contract.
    /// @param _positionManager Address of the PositionManager contract.
    /// @param _relayerContract Address of the Relayer contract.
    /// @param _owner Address of the contract owner (typically a TimelockController).
    function initialize(
        address _zkVerifier,
        address _positionManager,
        address _relayerContract,
        address _owner
    ) external initializer {
        __Pausable_init();
        __Ownable_init(_owner);

        zkVerifier = _zkVerifier;
        positionManager = IPositionManager(_positionManager);
        relayerContract = _relayerContract;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Operations
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deposits tokens into the privacy pool (backward-compatible, no encrypted data).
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

    /// @notice Deposits tokens with encrypted position metadata.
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

    /// @notice Borrows tokens (backward-compatible, no encrypted data).
    function borrow(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeBorrow(proof, publicInputs, "");
    }

    /// @notice Borrows tokens with encrypted position metadata.
    function borrow(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeBorrow(proof, publicInputs, encryptedData);
    }

    /// @notice Repays debt (backward-compatible, no encrypted data).
    function repay(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        uint256 repayAmount,
        address repayAsset
    ) external nonReentrant whenNotPaused {
        _executeRepay(proof, publicInputs, repayAmount, repayAsset, "");
    }

    /// @notice Repays debt with encrypted position metadata.
    function repay(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        uint256 repayAmount,
        address repayAsset,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeRepay(proof, publicInputs, repayAmount, repayAsset, encryptedData);
    }

    /// @notice Withdraws tokens (backward-compatible, no encrypted data).
    function withdraw(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeWithdraw(proof, publicInputs, "");
    }

    /// @notice Withdraws tokens with encrypted position metadata.
    function withdraw(
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes calldata encryptedData
    ) external nonReentrant whenNotPaused {
        _executeWithdraw(proof, publicInputs, encryptedData);
    }

    /// @notice Liquidates an unhealthy position (backward-compatible, no encrypted data).
    function liquidate(
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external nonReentrant whenNotPaused {
        _executeLiquidate(proof, publicInputs, "");
    }

    /// @notice Liquidates an unhealthy position with encrypted residual note metadata.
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
    function setAllowedDenomination(address asset, uint256 amount, bool allowed) external onlyOwner {
        if (amount == 0) revert ZeroDenomination();
        allowedDenominations[asset][amount] = allowed;
        emit DenominationUpdated(asset, amount, allowed);
    }

    /// @notice Batch-sets whether multiple denominations are allowed for deposits of an asset.
    function setAllowedDenominations(address asset, uint256[] calldata amounts, bool allowed) external onlyOwner {
        for (uint256 i = 0; i < amounts.length; i++) {
            if (amounts[i] == 0) revert ZeroDenomination();
            allowedDenominations[asset][amounts[i]] = allowed;
            emit DenominationUpdated(asset, amounts[i], allowed);
        }
    }

    /// @notice Configures the protocol fee and fee recipient.
    /// @param feeBps The fee in basis points (max 1000 = 10%).
    /// @param _feeRecipient The address that receives collected fees.
    function setProtocolFee(uint256 feeBps, address _feeRecipient) external onlyOwner {
        if (feeBps > MAX_PROTOCOL_FEE_BPS) revert FeeTooHigh();
        protocolFeeBps = feeBps;
        feeRecipient = _feeRecipient;
    }

    /// @notice Pauses all operations. Callable by pause guardian or owner.
    /// @dev Intentional asymmetry: the guardian can pause quickly (emergency), but only the
    ///      owner (timelock) can unpause — preventing a compromised guardian from toggling state.
    function pause() external {
        if (msg.sender != pauseGuardian && msg.sender != owner()) revert OnlyPauseGuardianOrOwner();
        _pause();
    }

    /// @notice Unpauses all operations. Only callable by owner (timelock).
    /// @dev See `pause()` for the intentional guardian/owner asymmetry rationale.
    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Sets the pause guardian address.
    function setPauseGuardian(address _guardian) external onlyOwner {
        pauseGuardian = _guardian;
    }

    /// @notice Sets the encrypted data storage mode.
    /// @param _mode 0 = full on-chain (default), 1 = hash-only (off-chain blob).
    function setEncryptedDataMode(uint8 _mode) external onlyOwner {
        if (_mode > 1) revert InvalidMode();
        encryptedDataMode = _mode;
        emit EncryptedDataModeUpdated(_mode);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // UUPS Upgrade Authorization
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev Only the owner (timelock) can authorize upgrades.
    function _authorizeUpgrade(address) internal override onlyOwner {}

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
        if (!allowedDenominations[asset][amount]) revert InvalidDenomination();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_DEPOSIT, proof, publicInputs)) revert InvalidProof();

        unchecked { depositCount[asset][amount]++; }
        uint256 leafIndex = positionManager.insertLeaf(commitment);

        IERC20(asset).safeTransferFrom(msg.sender, address(this), amount);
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
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 borrowAmount = uint256(publicInputs[PI_BORROW_AMOUNT]);
        address recipient = address(uint160(uint256(publicInputs[PI_BORROW_RECIPIENT])));
        uint256 protocolId = uint256(publicInputs[PI_BORROW_PROTOCOL]);
        address borrowAsset = address(uint160(uint256(publicInputs[PI_BORROW_ASSET])));

        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_BORROW, proof, publicInputs)) revert InvalidProof();

        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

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
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 protocolId = uint256(publicInputs[PI_REPAY_PROTOCOL]);

        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_REPAY, proof, publicInputs)) revert InvalidProof();

        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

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
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 withdrawAmount = uint256(publicInputs[PI_WITHDRAW_AMOUNT]);
        address recipient = address(uint160(uint256(publicInputs[PI_WITHDRAW_RECIPIENT])));
        uint256 protocolId = uint256(publicInputs[PI_WITHDRAW_PROTOCOL]);
        address withdrawAsset = address(uint160(uint256(publicInputs[PI_WITHDRAW_ASSET])));

        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_WITHDRAW, proof, publicInputs)) revert InvalidProof();

        positionManager.markNullified(nullifier);

        if (newCommitment != bytes32(0)) {
            uint256 leafIndex = positionManager.insertLeaf(newCommitment);
            emit NoteCreated(newCommitment, leafIndex);
        }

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
        bytes32 merkleRoot = publicInputs[PI_MERKLE_ROOT];
        bytes32 nullifier = publicInputs[PI_NULLIFIER];
        bytes32 newCommitment = publicInputs[PI_NEW_COMMITMENT];
        uint256 liquidatedCollateral = uint256(publicInputs[PI_LIQ_COLLATERAL]);
        uint256 liquidatedDebt = uint256(publicInputs[PI_LIQ_DEBT]);
        uint256 protocolId = uint256(publicInputs[PI_LIQ_PROTOCOL]);
        address liquidator = address(uint160(uint256(publicInputs[PI_LIQ_LIQUIDATOR])));
        address collateralAsset = address(uint160(uint256(publicInputs[PI_LIQ_COLLATERAL_ASSET])));
        address debtAsset = address(uint160(uint256(publicInputs[PI_LIQ_DEBT_ASSET])));

        if (!positionManager.isKnownRoot(merkleRoot)) revert MerkleRootNotRecent();
        if (address(adapters[protocolId]) == address(0)) revert UnsupportedProtocol();
        if (!_verifyProof(CIRCUIT_LIQUIDATE, proof, publicInputs)) revert InvalidProof();

        positionManager.markNullified(nullifier);
        uint256 leafIndex = positionManager.insertLeaf(newCommitment);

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
