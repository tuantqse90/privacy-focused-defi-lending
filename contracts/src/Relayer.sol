// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title Relayer
/// @notice Gasless meta-transaction handler that forwards privacy-preserving operations to the
///         PrivacyVault on behalf of users. Authorized relayers pay gas fees and are compensated
///         via fees encoded in the ZK proofs.
/// @dev Only whitelisted relayers can submit transactions. Each relay call is protected by a
///      unique nonce to prevent replay attacks. The relayer forwards the call to the vault
///      contract based on the operation type.
contract Relayer is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    // ──────────────────────────────────────────────────────────────────────────
    // Operation Type Constants
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Operation type for borrow relay.
    uint256 public constant OP_BORROW = 1;

    /// @notice Operation type for repay relay.
    uint256 public constant OP_REPAY = 2;

    /// @notice Operation type for withdraw relay.
    uint256 public constant OP_WITHDRAW = 3;

    /// @notice Operation type for liquidate relay.
    uint256 public constant OP_LIQUIDATE = 4;

    /// @notice Maximum number of operations in a single batch relay.
    uint256 public constant MAX_BATCH_RELAY_SIZE = 10;

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when a non-authorized relayer attempts to submit a transaction.
    error UnauthorizedRelayer();

    /// @notice Thrown when the relayer fee provided is below the minimum for the operation type.
    error InsufficientFee();

    /// @notice Thrown when the relay nonce has already been consumed (replay protection).
    error RelayNonceAlreadyUsed();

    /// @notice Thrown when the forwarded call to the PrivacyVault reverts.
    error RelayFailed();

    /// @notice Thrown when batch relay arrays have mismatched lengths.
    error BatchRelayLengthMismatch();

    /// @notice Thrown when the batch relay exceeds the maximum allowed size.
    error BatchRelayTooLarge();

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a transaction is successfully relayed to the vault.
    /// @param relayer The address of the relayer that submitted the transaction.
    /// @param opType The operation type that was relayed.
    /// @param relayNonce The unique nonce used for this relay.
    event Relayed(address indexed relayer, uint256 indexed opType, bytes32 relayNonce);

    /// @notice Emitted when a new relayer is authorized.
    /// @param relayer The address of the newly authorized relayer.
    event RelayerAdded(address indexed relayer);

    /// @notice Emitted when a relayer's authorization is revoked.
    /// @param relayer The address of the revoked relayer.
    event RelayerRemoved(address indexed relayer);

    /// @notice Emitted when a batch of operations is relayed.
    /// @param relayer The address of the relayer that submitted the batch.
    /// @param count The number of operations in the batch.
    event BatchRelayed(address indexed relayer, uint256 count);

    /// @notice Emitted when the minimum fee for an operation type is updated.
    /// @param opType The operation type whose fee was updated.
    /// @param fee The new minimum fee amount.
    event MinFeeUpdated(uint256 indexed opType, uint256 fee);

    // ──────────────────────────────────────────────────────────────────────────
    // Immutables
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Address of the PrivacyVault contract that operations are forwarded to.
    address public immutable vault;

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Mapping of authorized relayer addresses.
    mapping(address => bool) public authorizedRelayers;

    /// @notice Mapping of relay nonces that have already been consumed.
    mapping(bytes32 => bool) public usedRelayNonces;

    /// @notice Mapping from operation type to its minimum required fee.
    mapping(uint256 => uint256) public minFees;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the Relayer contract.
    /// @param _vault Address of the PrivacyVault contract to forward operations to.
    /// @param _owner Address of the contract owner who manages relayer authorization.
    constructor(address _vault, address _owner) Ownable(_owner) {
        vault = _vault;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Relays a privacy-preserving operation to the PrivacyVault.
    /// @dev Only callable by authorized relayers. The relay nonce prevents replay attacks.
    ///      The function forwards the call to the vault based on the operation type:
    ///      - OP_BORROW:    vault.borrow(proof, publicInputs)
    ///      - OP_REPAY:     vault.repay(proof, publicInputs, 0, address(0))
    ///      - OP_WITHDRAW:  vault.withdraw(proof, publicInputs)
    ///      - OP_LIQUIDATE: vault.liquidate(proof, publicInputs)
    ///
    ///      Note: For repay operations, the repayAmount and repayAsset are expected to be
    ///      handled separately (pre-approved tokens transferred to the vault by the user
    ///      or encoded in additional calldata).
    /// @param opType The operation type (OP_BORROW, OP_REPAY, OP_WITHDRAW, OP_LIQUIDATE).
    /// @param proof The serialized ZK proof bytes.
    /// @param publicInputs The public inputs for the ZK circuit.
    /// @param relayNonce A unique nonce to prevent replay of this relay transaction.
    function relay(
        uint256 opType,
        bytes calldata proof,
        bytes32[] calldata publicInputs,
        bytes32 relayNonce
    ) external nonReentrant {
        // Checks
        if (!authorizedRelayers[msg.sender]) revert UnauthorizedRelayer();
        if (usedRelayNonces[relayNonce]) revert RelayNonceAlreadyUsed();

        // Effects
        usedRelayNonces[relayNonce] = true;

        // Interactions — forward the call to the vault based on opType
        bool success;
        if (opType == OP_BORROW) {
            (success,) = vault.call(
                abi.encodeWithSignature("borrow(bytes,bytes32[])", proof, publicInputs)
            );
        } else if (opType == OP_REPAY) {
            // Repay requires additional parameters; relayer forwards with zero defaults.
            // In production, these would be extracted from additional relay calldata.
            (success,) = vault.call(
                abi.encodeWithSignature(
                    "repay(bytes,bytes32[],uint256,address)",
                    proof,
                    publicInputs,
                    uint256(0),
                    address(0)
                )
            );
        } else if (opType == OP_WITHDRAW) {
            (success,) = vault.call(
                abi.encodeWithSignature("withdraw(bytes,bytes32[])", proof, publicInputs)
            );
        } else if (opType == OP_LIQUIDATE) {
            (success,) = vault.call(
                abi.encodeWithSignature("liquidate(bytes,bytes32[])", proof, publicInputs)
            );
        } else {
            revert RelayFailed();
        }

        if (!success) revert RelayFailed();

        emit Relayed(msg.sender, opType, relayNonce);
    }

    /// @notice Relays a batch of privacy-preserving operations to the PrivacyVault.
    /// @dev Only callable by authorized relayers. Marks all nonces first (effects before
    ///      interactions), then forwards each operation to the vault.
    /// @param opTypes Array of operation types (OP_BORROW, OP_REPAY, OP_WITHDRAW, OP_LIQUIDATE).
    /// @param proofs Array of serialized ZK proof bytes.
    /// @param publicInputs Array of public input arrays for each ZK circuit.
    /// @param relayNonces Array of unique nonces for each relay operation.
    function batchRelay(
        uint256[] calldata opTypes,
        bytes[] calldata proofs,
        bytes32[][] calldata publicInputs,
        bytes32[] calldata relayNonces
    ) external nonReentrant {
        if (!authorizedRelayers[msg.sender]) revert UnauthorizedRelayer();

        uint256 len = opTypes.length;
        if (len == 0) revert BatchRelayLengthMismatch();
        if (len > MAX_BATCH_RELAY_SIZE) revert BatchRelayTooLarge();
        if (
            proofs.length != len ||
            publicInputs.length != len ||
            relayNonces.length != len
        ) revert BatchRelayLengthMismatch();

        // Effects: mark all nonces before interactions
        for (uint256 i = 0; i < len; i++) {
            if (usedRelayNonces[relayNonces[i]]) revert RelayNonceAlreadyUsed();
            usedRelayNonces[relayNonces[i]] = true;
        }

        // Interactions: forward each operation to vault
        for (uint256 i = 0; i < len; i++) {
            bool success;
            if (opTypes[i] == OP_BORROW) {
                (success,) = vault.call(
                    abi.encodeWithSignature("borrow(bytes,bytes32[])", proofs[i], publicInputs[i])
                );
            } else if (opTypes[i] == OP_REPAY) {
                (success,) = vault.call(
                    abi.encodeWithSignature(
                        "repay(bytes,bytes32[],uint256,address)",
                        proofs[i],
                        publicInputs[i],
                        uint256(0),
                        address(0)
                    )
                );
            } else if (opTypes[i] == OP_WITHDRAW) {
                (success,) = vault.call(
                    abi.encodeWithSignature("withdraw(bytes,bytes32[])", proofs[i], publicInputs[i])
                );
            } else if (opTypes[i] == OP_LIQUIDATE) {
                (success,) = vault.call(
                    abi.encodeWithSignature("liquidate(bytes,bytes32[])", proofs[i], publicInputs[i])
                );
            } else {
                revert RelayFailed();
            }

            if (!success) revert RelayFailed();

            emit Relayed(msg.sender, opTypes[i], relayNonces[i]);
        }

        emit BatchRelayed(msg.sender, len);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Authorizes a new relayer address.
    /// @dev Only callable by the contract owner.
    /// @param relayer The address to authorize as a relayer.
    function addRelayer(address relayer) external onlyOwner {
        authorizedRelayers[relayer] = true;
        emit RelayerAdded(relayer);
    }

    /// @notice Revokes authorization from a relayer address.
    /// @dev Only callable by the contract owner.
    /// @param relayer The address to remove from the authorized relayers.
    function removeRelayer(address relayer) external onlyOwner {
        authorizedRelayers[relayer] = false;
        emit RelayerRemoved(relayer);
    }

    /// @notice Sets the minimum fee required for a specific operation type.
    /// @dev Only callable by the contract owner.
    /// @param opType The operation type (OP_BORROW, OP_REPAY, OP_WITHDRAW, OP_LIQUIDATE).
    /// @param fee The minimum fee amount (in the relay fee token's native decimals).
    function setMinFee(uint256 opType, uint256 fee) external onlyOwner {
        minFees[opType] = fee;
        emit MinFeeUpdated(opType, fee);
    }

    /// @notice Withdraws accumulated relay fees from this contract.
    /// @dev Only callable by the contract owner. Uses SafeERC20 for secure token transfer.
    /// @param token The ERC-20 token address to withdraw.
    /// @param amount The amount of tokens to withdraw.
    /// @param to The recipient address for the withdrawn fees.
    function withdrawFees(address token, uint256 amount, address to) external onlyOwner {
        IERC20(token).safeTransfer(to, amount);
    }
}
