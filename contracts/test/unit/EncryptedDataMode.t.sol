// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

contract EncryptedDataModeTest is Test {
    event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData);
    event EncryptedNoteDataHash(bytes32 indexed commitment, bytes32 dataHash);
    event EncryptedDataModeUpdated(uint8 mode);
    event NoteCreated(bytes32 indexed commitment, uint256 leafIndex);
    event Deposit(bytes32 indexed commitment, address indexed asset, uint256 protocolId);
    event Borrow(bytes32 indexed nullifier, bytes32 indexed newCommitment, uint256 protocolId);

    PrivacyVaultUpgradeable vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    address owner = address(this);
    address user = address(0x1);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        bytes memory initData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(mockPM), address(0x2), owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(vaultImpl), initData);
        vault = PrivacyVaultUpgradeable(address(proxy));

        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────────────────────────────────

    function _makeDeposit(bytes32 commitment, bytes memory encData) internal {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, proof, publicInputs, encData);
    }

    function _makeBorrow(bytes memory encData) internal {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = bytes32(uint256(1)); // merkle root
        publicInputs[1] = bytes32(uint256(0xDEAD)); // nullifier
        publicInputs[2] = bytes32(uint256(0xBEEF)); // new commitment
        publicInputs[3] = bytes32(uint256(1e18)); // borrow amount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234)))); // recipient
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID)); // protocol
        publicInputs[6] = bytes32(uint256(uint160(address(token)))); // borrow asset

        vault.borrow(proof, publicInputs, encData);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_defaultMode_isZero() public view {
        assertEq(vault.encryptedDataMode(), 0);
    }

    function test_setMode_onlyOwner() public {
        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.setEncryptedDataMode(1);
    }

    function test_setMode_invalidMode_reverts() public {
        vm.expectRevert(PrivacyVaultUpgradeable.InvalidMode.selector);
        vault.setEncryptedDataMode(2);
    }

    function test_deposit_fullMode_emitsFullEvent() public {
        // Mode 0 (default) — should emit EncryptedNoteData with full blob
        bytes32 commitment = keccak256(abi.encodePacked("full_mode_test"));
        bytes memory encData = hex"deadbeef1234567890abcdef";

        vm.expectEmit(true, false, false, true, address(vault));
        emit EncryptedNoteData(commitment, encData);

        _makeDeposit(commitment, encData);
    }

    function test_deposit_hashMode_emitsHashEvent() public {
        // Switch to mode 1
        vm.expectEmit(false, false, false, true, address(vault));
        emit EncryptedDataModeUpdated(1);
        vault.setEncryptedDataMode(1);
        assertEq(vault.encryptedDataMode(), 1);

        bytes32 commitment = keccak256(abi.encodePacked("hash_mode_test"));
        bytes memory encData = hex"deadbeef1234567890abcdef";
        bytes32 expectedHash = keccak256(encData);

        vm.expectEmit(true, false, false, true, address(vault));
        emit EncryptedNoteDataHash(commitment, expectedHash);

        _makeDeposit(commitment, encData);
    }

    function test_hashCorrectness() public {
        vault.setEncryptedDataMode(1);

        bytes32 commitment = keccak256(abi.encodePacked("hash_correctness_test"));
        bytes memory encData = hex"cafebabe0102030405060708090a0b0c0d0e0f";

        _makeDeposit(commitment, encData);

        // Verify the hash by recording logs
        vm.recordLogs();
        bytes32 commitment2 = keccak256(abi.encodePacked("hash_correctness_test_2"));
        _makeDeposit(commitment2, encData);

        Vm.Log[] memory entries = vm.getRecordedLogs();
        // Find EncryptedNoteDataHash event
        bool found = false;
        for (uint256 i = 0; i < entries.length; i++) {
            if (entries[i].topics[0] == keccak256("EncryptedNoteDataHash(bytes32,bytes32)")) {
                bytes32 emittedHash = abi.decode(entries[i].data, (bytes32));
                assertEq(emittedHash, keccak256(encData));
                found = true;
                break;
            }
        }
        assertTrue(found, "EncryptedNoteDataHash event not found");
    }

    function test_borrow_hashMode() public {
        // First do a deposit so state is valid
        bytes32 commitment = keccak256(abi.encodePacked("borrow_setup"));
        _makeDeposit(commitment, "");

        // Switch to hash mode
        vault.setEncryptedDataMode(1);

        bytes memory encData = hex"b0bb0eeee11cc11aaaa0ff00ddddaaaa";
        bytes32 expectedHash = keccak256(encData);

        vm.recordLogs();
        _makeBorrow(encData);

        Vm.Log[] memory entries = vm.getRecordedLogs();
        bool found = false;
        for (uint256 i = 0; i < entries.length; i++) {
            if (entries[i].topics[0] == keccak256("EncryptedNoteDataHash(bytes32,bytes32)")) {
                bytes32 emittedHash = abi.decode(entries[i].data, (bytes32));
                assertEq(emittedHash, expectedHash);
                found = true;
                break;
            }
        }
        assertTrue(found, "EncryptedNoteDataHash event not found in borrow");
    }

    function test_noEncryptedData_noEvent_eitherMode() public {
        // Mode 0 — no encrypted data
        bytes32 commitment1 = keccak256(abi.encodePacked("no_enc_mode0"));
        vm.recordLogs();
        _makeDeposit(commitment1, "");
        Vm.Log[] memory entries = vm.getRecordedLogs();
        for (uint256 i = 0; i < entries.length; i++) {
            assertTrue(
                entries[i].topics[0] != keccak256("EncryptedNoteData(bytes32,bytes)"),
                "Should not emit EncryptedNoteData for empty data"
            );
            assertTrue(
                entries[i].topics[0] != keccak256("EncryptedNoteDataHash(bytes32,bytes32)"),
                "Should not emit EncryptedNoteDataHash for empty data"
            );
        }

        // Mode 1 — no encrypted data
        vault.setEncryptedDataMode(1);
        bytes32 commitment2 = keccak256(abi.encodePacked("no_enc_mode1"));
        vm.recordLogs();
        _makeDeposit(commitment2, "");
        entries = vm.getRecordedLogs();
        for (uint256 i = 0; i < entries.length; i++) {
            assertTrue(
                entries[i].topics[0] != keccak256("EncryptedNoteData(bytes32,bytes)"),
                "Should not emit EncryptedNoteData for empty data in mode 1"
            );
            assertTrue(
                entries[i].topics[0] != keccak256("EncryptedNoteDataHash(bytes32,bytes32)"),
                "Should not emit EncryptedNoteDataHash for empty data in mode 1"
            );
        }
    }
}
