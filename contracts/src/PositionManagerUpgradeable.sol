// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

import {IPositionManager} from "./interfaces/IPositionManager.sol";
import {PoseidonT3} from "./PoseidonT3.sol";

/// @title PositionManagerUpgradeable
/// @notice UUPS-upgradeable incremental Merkle tree (depth 20) with nullifier tracking.
/// @dev Uses ERC-7201 namespaced storage (via OZ Upgradeable bases) for proxy safety.
///      The vault address is stored in regular storage (not immutable) to support proxy deployment.
contract PositionManagerUpgradeable is
    Initializable,
    OwnableUpgradeable,
    UUPSUpgradeable,
    IPositionManager
{
    // ──────────────────────────────────────────────────────────────────────────
    // Constants
    // ──────────────────────────────────────────────────────────────────────────

    uint256 public constant TREE_DEPTH = 20;
    uint256 public constant MAX_LEAVES = 2 ** 20;
    uint256 public constant ROOTS_HISTORY_SIZE = 100;

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    uint256 public nextLeafIndex;
    bytes32 public currentRoot;
    uint256 public currentRootIndex;
    bytes32[100] public rootHistory;
    bytes32[20] public filledSubtrees;
    bytes32[20] public zeroHashes;
    mapping(bytes32 => bool) public usedNullifiers;

    /// @notice Address of the PrivacyVault contract (sole caller for state-changing operations).
    address public vault;

    /// @dev Storage gap for future upgrades. 50 - 1 (vault) = 49.
    uint256[49] private __gap;

    // ──────────────────────────────────────────────────────────────────────────
    // Modifiers
    // ──────────────────────────────────────────────────────────────────────────

    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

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

    /// @notice Initializes the proxy with vault address and empty Merkle tree.
    /// @param _vault Address of the PrivacyVault proxy that will call insertLeaf/markNullified.
    /// @param _owner Address of the contract owner (typically a TimelockController).
    function initialize(address _vault, address _owner) external initializer {
        __Ownable_init(_owner);

        vault = _vault;

        // Precompute zero hashes: zeroHashes[0] = Poseidon(0, 0)
        zeroHashes[0] = bytes32(PoseidonT3.hash(0, 0));
        for (uint256 i = 1; i < TREE_DEPTH; i++) {
            zeroHashes[i] = bytes32(PoseidonT3.hash(uint256(zeroHashes[i - 1]), uint256(zeroHashes[i - 1])));
        }

        // Initial root = hash of two topmost zero hashes
        currentRoot = bytes32(
            PoseidonT3.hash(uint256(zeroHashes[TREE_DEPTH - 1]), uint256(zeroHashes[TREE_DEPTH - 1]))
        );
        rootHistory[0] = currentRoot;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // External Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc IPositionManager
    function insertLeaf(bytes32 commitment) external onlyVault returns (uint256 index) {
        if (nextLeafIndex >= MAX_LEAVES) revert TreeFull();

        index = nextLeafIndex;
        bytes32 currentHash = commitment;

        uint256 currentIndex = index;
        for (uint256 i = 0; i < TREE_DEPTH; i++) {
            if (currentIndex % 2 == 0) {
                filledSubtrees[i] = currentHash;
                currentHash = _hashLeftRight(currentHash, zeroHashes[i]);
            } else {
                currentHash = _hashLeftRight(filledSubtrees[i], currentHash);
            }
            currentIndex /= 2;
        }

        currentRoot = currentHash;
        uint256 newRootIndex = (currentRootIndex + 1) % ROOTS_HISTORY_SIZE;
        currentRootIndex = newRootIndex;
        rootHistory[newRootIndex] = currentRoot;

        nextLeafIndex = index + 1;

        emit LeafInserted(commitment, index, currentRoot);
    }

    /// @inheritdoc IPositionManager
    function insertLeaves(bytes32[] calldata commitments) external onlyVault returns (uint256[] memory indices) {
        uint256 len = commitments.length;
        if (len == 0) revert EmptyBatch();
        if (nextLeafIndex + len > MAX_LEAVES) revert TreeFull();

        indices = new uint256[](len);

        for (uint256 n = 0; n < len; n++) {
            uint256 index = nextLeafIndex;
            bytes32 currentHash = commitments[n];

            uint256 currentIndex = index;
            for (uint256 i = 0; i < TREE_DEPTH; i++) {
                if (currentIndex % 2 == 0) {
                    filledSubtrees[i] = currentHash;
                    currentHash = _hashLeftRight(currentHash, zeroHashes[i]);
                } else {
                    currentHash = _hashLeftRight(filledSubtrees[i], currentHash);
                }
                currentIndex /= 2;
            }

            currentRoot = currentHash;
            nextLeafIndex = index + 1;
            indices[n] = index;

            emit LeafInserted(commitments[n], index, currentRoot);
        }

        // Store only the final root in history (intermediate roots are transient)
        uint256 newRootIndex = (currentRootIndex + 1) % ROOTS_HISTORY_SIZE;
        currentRootIndex = newRootIndex;
        rootHistory[newRootIndex] = currentRoot;
    }

    /// @inheritdoc IPositionManager
    function markNullified(bytes32 nullifier) external onlyVault {
        if (usedNullifiers[nullifier]) revert NullifierAlreadyUsed(nullifier);
        usedNullifiers[nullifier] = true;
        emit NullifierMarked(nullifier);
    }

    /// @inheritdoc IPositionManager
    function isKnownRoot(bytes32 root) external view returns (bool) {
        if (root == bytes32(0)) return false;

        uint256 idx = currentRootIndex;
        for (uint256 i = 0; i < ROOTS_HISTORY_SIZE; i++) {
            if (rootHistory[idx] == root) return true;
            if (idx == 0) {
                idx = ROOTS_HISTORY_SIZE - 1;
            } else {
                idx--;
            }
        }
        return false;
    }

    /// @inheritdoc IPositionManager
    function isNullified(bytes32 nullifier) external view returns (bool) {
        return usedNullifiers[nullifier];
    }

    /// @inheritdoc IPositionManager
    function getRoot() external view returns (bytes32) {
        return currentRoot;
    }

    /// @inheritdoc IPositionManager
    function getLeafIndex() external view returns (uint256) {
        return nextLeafIndex;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // UUPS Upgrade Authorization
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev Only the owner (timelock) can authorize upgrades.
    function _authorizeUpgrade(address) internal override onlyOwner {}

    // ──────────────────────────────────────────────────────────────────────────
    // Internal Functions
    // ──────────────────────────────────────────────────────────────────────────

    function _hashLeftRight(bytes32 left, bytes32 right) internal pure returns (bytes32) {
        return bytes32(PoseidonT3.hash(uint256(left), uint256(right)));
    }
}
