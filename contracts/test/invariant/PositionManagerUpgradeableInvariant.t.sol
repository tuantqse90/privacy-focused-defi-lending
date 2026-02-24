// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";

/// @title PMUpgradeableHandler
/// @notice Handler contract for PositionManagerUpgradeable invariant testing.
///         Routes calls through the vault address since PM enforces onlyVault.
contract PMUpgradeableHandler {
    PositionManagerUpgradeable public pm;
    address public vault;
    uint256 public ghostInsertCount;
    mapping(bytes32 => bool) public ghostNullifiers;
    uint256 public ghostNullifierCount;

    constructor(PositionManagerUpgradeable _pm, address _vault) {
        pm = _pm;
        vault = _vault;
    }

    function insertLeaf(bytes32 commitment) external {
        if (pm.nextLeafIndex() < pm.MAX_LEAVES()) {
            (bool success,) = vault.call(
                abi.encodeWithSignature("forwardInsertLeaf(bytes32)", commitment)
            );
            if (success) ghostInsertCount++;
        }
    }

    function markNullified(bytes32 nullifier) external {
        if (ghostNullifiers[nullifier]) return; // Skip already used
        (bool success,) = vault.call(
            abi.encodeWithSignature("forwardMarkNullified(bytes32)", nullifier)
        );
        if (success) {
            ghostNullifiers[nullifier] = true;
            ghostNullifierCount++;
        }
    }
}

/// @title PositionManagerUpgradeableInvariantTest
/// @notice Invariant tests for PositionManagerUpgradeable via UUPS proxy.
contract PositionManagerUpgradeableInvariantTest is Test {
    PositionManagerUpgradeable pm;
    PMUpgradeableHandler handler;

    function setUp() public {
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (address(this), address(this)) // this contract is the vault
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        pm = PositionManagerUpgradeable(address(pmProxy));

        handler = new PMUpgradeableHandler(pm, address(this));
        targetContract(address(handler));
    }

    /// @notice Forward insertLeaf from handler through this contract (vault).
    function forwardInsertLeaf(bytes32 commitment) external {
        pm.insertLeaf(commitment);
    }

    /// @notice Forward markNullified from handler through this contract (vault).
    function forwardMarkNullified(bytes32 nullifier) external {
        pm.markNullified(nullifier);
    }

    /// @notice Invariant: leaf index via proxy always matches ghost insert count.
    function invariant_leafIndex_viaProxy() public view {
        assertEq(pm.nextLeafIndex(), handler.ghostInsertCount());
    }

    /// @notice Invariant: current root is always known via proxy.
    function invariant_currentRoot_known_viaProxy() public view {
        assertTrue(pm.isKnownRoot(pm.currentRoot()));
    }

    /// @notice Invariant: tree depth constant is always 20.
    function invariant_treeDepth_constant() public view {
        assertEq(pm.TREE_DEPTH(), 20);
        assertEq(pm.MAX_LEAVES(), 2 ** 20);
    }
}
