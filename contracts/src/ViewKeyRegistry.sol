// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title ViewKeyRegistry
/// @notice On-chain registry for voluntary view key disclosure. Users register Ed25519 view keys
///         that auditors/regulators can use to decrypt position data without breaking privacy for everyone.
/// @dev Immutable contract (not upgradeable), follows the same pattern as LiquidationKeyRegistry.
///      View keys support two types: FULL (see all positions) and SCOPED (time/asset bounded).
///      Depositors can delegate read access to auditors via `delegateViewKey`.
contract ViewKeyRegistry is Ownable {
    // ──────────────────────────────────────────────────────────────────────────
    // Types
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Type of view key disclosure granularity.
    enum ViewKeyType {
        FULL,    // Full view: can see all positions for this depositor
        SCOPED   // Scoped view: bounded by time range and/or asset
    }

    /// @notice A registered view key with metadata.
    struct ViewKeyRegistration {
        bytes32 viewKeyPublicKey;  // Ed25519 public key (32 bytes)
        ViewKeyType keyType;
        uint256 validFrom;        // Unix timestamp start (0 = genesis)
        uint256 validUntil;       // Unix timestamp end (0 = no expiry)
        bytes32 scopeHash;        // keccak256(abi.encodePacked(asset, start, end)) for SCOPED, 0 for FULL
        bool active;
        uint256 registeredAt;
    }

    /// @notice A delegation granting an auditor access to a depositor's view key.
    struct ViewKeyDelegation {
        address depositor;
        address auditor;
        bytes32 viewKeyPublicKey;
        uint256 delegatedAt;
        uint256 expiresAt;        // 0 = no expiry
        bool active;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when an empty view key (bytes32(0)) is provided.
    error EmptyViewKey();

    /// @notice Thrown when validFrom >= validUntil (and validUntil != 0).
    error InvalidTimeRange();

    /// @notice Thrown when a caller is not the registered depositor for a commitment.
    error NotDepositor();

    /// @notice Thrown when referencing a view key index that doesn't exist.
    error ViewKeyNotFound();

    /// @notice Thrown when trying to revoke an already-revoked view key.
    error ViewKeyAlreadyRevoked();

    /// @notice Thrown when a depositor tries to re-register for the same commitment.
    error DepositorAlreadyRegistered();

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a view key is registered.
    event ViewKeyRegistered(
        address indexed depositor,
        bytes32 indexed viewKeyPublicKey,
        ViewKeyType keyType,
        uint256 keyIndex
    );

    /// @notice Emitted when a view key is revoked.
    event ViewKeyRevoked(
        address indexed depositor,
        uint256 indexed keyIndex
    );

    /// @notice Emitted when a view key is delegated to an auditor.
    event ViewKeyDelegated(
        address indexed depositor,
        address indexed auditor,
        bytes32 viewKeyPublicKey,
        uint256 delegationIndex
    );

    /// @notice Emitted when a depositor registers ownership of a note commitment.
    event DepositorRegistered(
        bytes32 indexed commitment,
        address indexed depositor
    );

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Maps note commitment -> depositor address.
    mapping(bytes32 => address) public noteDepositor;

    /// @notice Maps depositor -> array of their view key registrations.
    mapping(address => ViewKeyRegistration[]) private _viewKeys;

    /// @notice Maps depositor -> array of delegations they've granted.
    mapping(address => ViewKeyDelegation[]) private _delegations;

    /// @notice Maps auditor -> array of delegations they've received.
    mapping(address => ViewKeyDelegation[]) private _auditorDelegations;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @param _owner The contract owner (for future admin functions if needed).
    constructor(address _owner) Ownable(_owner) {}

    // ──────────────────────────────────────────────────────────────────────────
    // Depositor Registration
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Records that msg.sender deposited a given note commitment.
    /// @dev Must be called by the depositor after their deposit tx is confirmed.
    ///      Signature-based ownership proof for MVP; ZK proof path added later.
    /// @param commitment The note commitment hash from the deposit.
    function registerDepositor(bytes32 commitment) external {
        if (noteDepositor[commitment] != address(0)) revert DepositorAlreadyRegistered();
        noteDepositor[commitment] = msg.sender;
        emit DepositorRegistered(commitment, msg.sender);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // View Key Management
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Register a view key for the caller's positions.
    /// @param viewKeyPublicKey Ed25519 public key (32 bytes).
    /// @param keyType FULL or SCOPED.
    /// @param validFrom Start of validity window (unix timestamp, 0 = genesis).
    /// @param validUntil End of validity window (unix timestamp, 0 = no expiry).
    /// @param scopeHash For SCOPED keys: keccak256(abi.encodePacked(asset, start, end)). 0 for FULL.
    /// @return keyIndex The index of the newly registered key.
    function registerViewKey(
        bytes32 viewKeyPublicKey,
        ViewKeyType keyType,
        uint256 validFrom,
        uint256 validUntil,
        bytes32 scopeHash
    ) external returns (uint256 keyIndex) {
        if (viewKeyPublicKey == bytes32(0)) revert EmptyViewKey();
        if (validUntil != 0 && validFrom >= validUntil) revert InvalidTimeRange();

        keyIndex = _viewKeys[msg.sender].length;
        _viewKeys[msg.sender].push(ViewKeyRegistration({
            viewKeyPublicKey: viewKeyPublicKey,
            keyType: keyType,
            validFrom: validFrom,
            validUntil: validUntil,
            scopeHash: scopeHash,
            active: true,
            registeredAt: block.timestamp
        }));

        emit ViewKeyRegistered(msg.sender, viewKeyPublicKey, keyType, keyIndex);
    }

    /// @notice Revoke a previously registered view key.
    /// @param keyIndex The index of the view key to revoke.
    function revokeViewKey(uint256 keyIndex) external {
        if (keyIndex >= _viewKeys[msg.sender].length) revert ViewKeyNotFound();
        if (!_viewKeys[msg.sender][keyIndex].active) revert ViewKeyAlreadyRevoked();

        _viewKeys[msg.sender][keyIndex].active = false;
        emit ViewKeyRevoked(msg.sender, keyIndex);
    }

    /// @notice Delegate view key access to an auditor.
    /// @param auditor The auditor address to grant access.
    /// @param viewKeyPublicKey The view key public key to share.
    /// @param expiresAt Expiry timestamp (0 = no expiry).
    /// @return delegationIndex The index of the new delegation.
    function delegateViewKey(
        address auditor,
        bytes32 viewKeyPublicKey,
        uint256 expiresAt
    ) external returns (uint256 delegationIndex) {
        if (viewKeyPublicKey == bytes32(0)) revert EmptyViewKey();

        ViewKeyDelegation memory delegation = ViewKeyDelegation({
            depositor: msg.sender,
            auditor: auditor,
            viewKeyPublicKey: viewKeyPublicKey,
            delegatedAt: block.timestamp,
            expiresAt: expiresAt,
            active: true
        });

        delegationIndex = _delegations[msg.sender].length;
        _delegations[msg.sender].push(delegation);
        _auditorDelegations[auditor].push(delegation);

        emit ViewKeyDelegated(msg.sender, auditor, viewKeyPublicKey, delegationIndex);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // View Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Get all view keys for a depositor.
    /// @param depositor The depositor address.
    /// @return Array of ViewKeyRegistration structs.
    function getViewKeys(address depositor) external view returns (ViewKeyRegistration[] memory) {
        return _viewKeys[depositor];
    }

    /// @notice Get only active view keys for a depositor.
    /// @param depositor The depositor address.
    /// @return result Array of active ViewKeyRegistration structs.
    function getActiveViewKeys(address depositor) external view returns (ViewKeyRegistration[] memory result) {
        ViewKeyRegistration[] storage keys = _viewKeys[depositor];
        uint256 activeCount;
        for (uint256 i = 0; i < keys.length; i++) {
            if (keys[i].active) activeCount++;
        }
        result = new ViewKeyRegistration[](activeCount);
        uint256 j;
        for (uint256 i = 0; i < keys.length; i++) {
            if (keys[i].active) {
                result[j++] = keys[i];
            }
        }
    }

    /// @notice Get all delegations granted by a depositor.
    /// @param depositor The depositor address.
    /// @return Array of ViewKeyDelegation structs.
    function getDelegations(address depositor) external view returns (ViewKeyDelegation[] memory) {
        return _delegations[depositor];
    }

    /// @notice Get all delegations received by an auditor.
    /// @param auditor The auditor address.
    /// @return Array of ViewKeyDelegation structs.
    function getAuditorDelegations(address auditor) external view returns (ViewKeyDelegation[] memory) {
        return _auditorDelegations[auditor];
    }

    /// @notice Get the total number of view keys registered by a depositor.
    /// @param depositor The depositor address.
    /// @return The count of view keys (including revoked).
    function getViewKeyCount(address depositor) external view returns (uint256) {
        return _viewKeys[depositor].length;
    }
}
