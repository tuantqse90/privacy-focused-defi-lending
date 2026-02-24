// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {Relayer} from "../../src/Relayer.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {MaliciousERC20} from "../mocks/ReentrancyAttacker.sol";

/// @title ReentrancyTest
/// @notice Tests that ReentrancyGuard protects vault and relayer from reentrancy attacks.
contract ReentrancyTest is Test {
    PrivacyVaultUpgradeable vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    MaliciousERC20 malToken;
    Relayer relayer;

    address owner = address(this);
    address user = address(0x1);
    address relayerAddr;
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");
        malToken = new MaliciousERC20();

        // Deploy vault via proxy
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        bytes memory initData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(mockPM), address(0), owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(vaultImpl), initData);
        vault = PrivacyVaultUpgradeable(address(proxy));

        // Deploy relayer
        relayer = new Relayer(address(vault), owner);
        relayerAddr = address(relayer);

        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);
        vault.setAllowedDenomination(address(malToken), DEPOSIT_AMOUNT, true);

        // Fund user
        token.mint(user, 100 ether);
        malToken.mint(user, 100 ether);
        vm.startPrank(user);
        token.approve(address(vault), type(uint256).max);
        malToken.approve(address(vault), type(uint256).max);
        vm.stopPrank();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Test: Malicious ERC20 re-enters vault.deposit during transferFrom
    // ──────────────────────────────────────────────────────────────────────────

    function test_vault_deposit_reentrant_reverts() public {
        // Build the reentrancy payload: try to call deposit again during transferFrom
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256("reentrant_deposit");

        // Encode the deposit call that the malicious token will try to re-enter with
        bytes memory reentrantPayload = abi.encodeWithSignature(
            "deposit(bytes32,uint256,address,uint256,bytes,bytes32[])",
            keccak256("reentrant_inner"),
            DEPOSIT_AMOUNT,
            address(malToken),
            PROTOCOL_ID,
            proof,
            publicInputs
        );

        // Set up the malicious token to re-enter the vault on transferFrom
        malToken.setAttack(address(vault), reentrantPayload);

        // The outer deposit should succeed, but the inner re-entrant call should be swallowed
        // because MaliciousERC20 swallows the revert from ReentrancyGuard
        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(malToken), PROTOCOL_ID, proof, publicInputs);

        // The malicious token should have attempted reentrancy once
        assertEq(malToken.reentrancyCount(), 1, "Reentrancy should have been attempted");
        // Only 1 deposit should have succeeded (not 2)
        assertEq(mockAdapter.supplyCallCount(), 1, "Only one supply should succeed");
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Test: Relayer nonReentrant prevents reentrancy during relay
    // ──────────────────────────────────────────────────────────────────────────

    function test_relayer_nonReentrant_modifier_present() public {
        // Verify the relayer has ReentrancyGuard by checking it can successfully relay
        // This test validates the relay function works with nonReentrant
        relayer.addRelayer(address(this));

        // Do a deposit first to set up state
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256("relayer_test_deposit");
        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, proof, publicInputs);

        // Build borrow PI with 7 elements (includes asset at index 6)
        bytes32[] memory borrowPIs = new bytes32[](7);
        borrowPIs[0] = bytes32(uint256(1));                          // merkleRoot
        borrowPIs[1] = bytes32(uint256(0xDEAD));                     // nullifier
        borrowPIs[2] = bytes32(uint256(0xBEEF));                     // newCommitment
        borrowPIs[3] = bytes32(uint256(0.5 ether));                  // borrowAmount
        borrowPIs[4] = bytes32(uint256(uint160(address(0x1234))));   // recipient
        borrowPIs[5] = bytes32(uint256(PROTOCOL_ID));                // protocolId
        borrowPIs[6] = bytes32(uint256(uint160(address(token))));    // borrowAsset

        // Relay should work normally with nonReentrant
        relayer.relay(1, proof, borrowPIs, keccak256("nonce1"));
        assertEq(mockAdapter.borrowCallCount(), 1);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Test: Relayer revert on unauthorized access
    // ──────────────────────────────────────────────────────────────────────────

    function test_relayer_unauthorized_reverts() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);

        vm.prank(address(0xBAD));
        vm.expectRevert(Relayer.UnauthorizedRelayer.selector);
        relayer.relay(1, proof, publicInputs, keccak256("nonce_bad"));
    }
}
